const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Bid = require('../models/Bid');
const Review = require('../models/Review');
const User = require('../models/User');
const Submission = require('../models/Submission');
const requireAuth = require('../middleware/requireAuth');
const optionalAuth = require('../middleware/optionalAuth');
const { notify } = require('../lib/notifications');
const { holdEscrow, releaseEscrow, credit } = require('../lib/wallet');
const { getSettings } = require('../lib/settings');
const { toCents } = require('../lib/money');

const router = express.Router();

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}
function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
// Keep only well-formed attachments that point at our own /uploads path; cap count.
function cleanAttachments(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .slice(0, 12)
    .map((a) => ({
      url: String(a?.url || ''),
      name: String(a?.name || 'file').slice(0, 200),
      size: Number(a?.size) || 0,
      mime: String(a?.mime || '').slice(0, 120),
    }))
    .filter((a) => a.url.startsWith('/uploads/'));
}

// ============================================================
// PUBLIC routes (browsing, with optional auth so logged-in users
// see "exclude my own" behaviour and can resolve their viewer state)
// ============================================================

// GET /api/orders — browse open orders with search + filters
//   ?q=...         text in title/description
//   ?category=...  exact match
//   ?location=...  partial match against the seeker's location
//   ?minPrice=...  / ?maxPrice=...  bounds on maxCommission
//   ?sort=newest|priceAsc|priceDesc
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const where = { status: 'open' };
    if (req.userId) where.seekerId = { $ne: req.userId };

    if (req.query.q) {
      const re = new RegExp(escapeRegex(req.query.q), 'i');
      where.$or = [{ title: re }, { description: re }];
    }
    if (req.query.category) {
      where.category = new RegExp(`^${escapeRegex(req.query.category)}$`, 'i');
    }
    const minPrice = Number(req.query.minPrice);
    const maxPrice = Number(req.query.maxPrice);
    if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
      where.maxCommission = {};
      if (Number.isFinite(minPrice)) where.maxCommission.$gte = minPrice;
      if (Number.isFinite(maxPrice)) where.maxCommission.$lte = maxPrice;
    }

    // Location filter joins through the seeker's profile.
    if (req.query.location) {
      const locRe = new RegExp(escapeRegex(req.query.location), 'i');
      const matchingSeekers = await User.find({ location: locRe }).select('_id').lean();
      const ids = matchingSeekers.map((u) => u._id);
      where.seekerId = req.userId
        ? { $in: ids, $ne: req.userId }
        : { $in: ids };
    }

    const sortMap = {
      newest:    { createdAt: -1 },
      priceAsc:  { maxCommission: 1 },
      priceDesc: { maxCommission: -1 },
    };
    const sort = sortMap[req.query.sort] || sortMap.newest;

    const orders = await Order.find(where)
      .sort(sort)
      .limit(100)
      .populate('seekerId', 'name avatarUrl location');
    return res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// AUTHENTICATED routes (declared BEFORE the public /:id catchall
// so that literal segments like /mine win path matching)
// ============================================================

// POST /api/orders — create a new Order.
// The full budget (maxCommission) is held in escrow from the Seeker's wallet at
// creation time, so the Seeker must have enough balance to cover it. The unused
// portion (budget − accepted bid) is refunded to the Seeker when a bid is
// accepted; the rest stays held until the order is verified or cancelled.
router.post('/', requireAuth, async (req, res, next) => {
  const { title, description, category, maxCommission } = req.body || {};

  if (!title || !description || maxCommission === undefined) {
    return res.status(400).json({ error: 'title, description, and maxCommission are required' });
  }
  const fee = Number(maxCommission);
  if (!Number.isFinite(fee) || fee <= 0) {
    return res.status(400).json({ error: 'maxCommission must be a positive number' });
  }

  const session = await mongoose.startSession();
  try {
    let order;
    await session.withTransaction(async () => {
      const escrowCents = toCents(fee);
      const [created] = await Order.create(
        [{
          seekerId: req.userId,
          title,
          description,
          category: category || '',
          maxCommission: fee,
          escrowCents,
          escrowStatus: 'held',
        }],
        { session }
      );
      // Debit the budget into escrow. Throws 402 insufficient_funds (and aborts
      // the whole transaction, so no order is created) if the wallet can't cover it.
      await holdEscrow(req.userId, escrowCents, { orderId: created._id }, session);
      order = created;
    });
    return res.status(201).json({ order });
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  } finally {
    session.endSession();
  }
});

// GET /api/orders/mine — orders I posted
router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const orders = await Order.find({ seekerId: req.userId })
      .sort({ createdAt: -1 })
      .populate('helperId', 'name avatarUrl');

    const ids = orders.map((o) => o._id);
    const bidCounts = await Bid.aggregate([
      { $match: { orderId: { $in: ids } } },
      { $group: { _id: '$orderId', count: { $sum: 1 } } },
    ]);
    const countMap = Object.fromEntries(bidCounts.map((b) => [b._id.toString(), b.count]));

    const enriched = orders.map((o) => ({
      ...o.toObject(),
      bidCount: countMap[o._id.toString()] || 0,
    }));
    return res.json({ orders: enriched });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/submit — Helper delivers (or re-delivers) the work with
// finishing notes + attachments. Moves in_progress -> completed (awaiting the
// Seeker's review). `/complete` is kept as an alias for backward compatibility.
async function submitWork(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid order id' });

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (!order.helperId || order.helperId.toString() !== req.userId) {
      return res.status(403).json({ error: 'Only the assigned Helper can submit work for this order' });
    }
    if (order.status !== 'in_progress') {
      return res.status(409).json({ error: `Order is ${order.status}; only in_progress orders can be submitted` });
    }

    const submission = await Submission.create({
      orderId: order._id,
      type: 'delivery',
      authorId: req.userId,
      text: (req.body?.text || '').toString().slice(0, 5000),
      attachments: cleanAttachments(req.body?.attachments),
    });

    order.status = 'completed';
    order.completedAt = new Date();
    await order.save();

    const helper = await User.findById(req.userId).select('name');
    await notify({
      userId: order.seekerId,
      actorId: req.userId,
      type: 'work_submitted',
      title: `${helper?.name || 'The helper'} submitted work for "${order.title}" — review it`,
      link: `/orders/${order._id}`,
      orderId: order._id,
    });

    return res.json({ order, submission });
  } catch (err) {
    next(err);
  }
}
router.post('/:id/submit', requireAuth, submitWork);
router.post('/:id/complete', requireAuth, submitWork);

// POST /api/orders/:id/revision — Seeker sends the work back for changes with
// notes + reference files. Moves completed -> in_progress so the Helper can resubmit.
router.post('/:id/revision', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid order id' });

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.seekerId.toString() !== req.userId) {
      return res.status(403).json({ error: 'Only the Seeker can request a revision' });
    }
    if (order.status !== 'completed') {
      return res.status(409).json({ error: `Order is ${order.status}; revisions can only be requested on submitted work` });
    }

    const submission = await Submission.create({
      orderId: order._id,
      type: 'revision_request',
      authorId: req.userId,
      text: (req.body?.text || '').toString().slice(0, 5000),
      attachments: cleanAttachments(req.body?.attachments),
    });

    order.status = 'in_progress';
    await order.save();

    if (order.helperId) {
      const seeker = await User.findById(req.userId).select('name');
      await notify({
        userId: order.helperId,
        actorId: req.userId,
        type: 'revision_requested',
        title: `${seeker?.name || 'The seeker'} requested changes on "${order.title}"`,
        link: `/orders/${order._id}`,
        orderId: order._id,
      });
    }

    return res.json({ order, submission });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/verify — Seeker verifies completion.
// Atomic: flip the order to `verified` AND release the held escrow to the helper
// (minus the platform fee) in one transaction. Funds release ONLY here, never on
// the Helper's "completed" mark — the two states are distinct on purpose.
router.post('/:id/verify', requireAuth, async (req, res, next) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid order id' });

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const order = await Order.findById(id).session(session);
      if (!order) throw Object.assign(new Error('Order not found'), { status: 404 });
      if (order.seekerId.toString() !== req.userId) {
        throw Object.assign(new Error('Only the Seeker can verify this order'), { status: 403 });
      }
      if (order.status !== 'completed') {
        throw Object.assign(new Error(`Order is ${order.status}; only completed orders can be verified`), { status: 409 });
      }

      // Release the escrow held at acceptance to the helper, minus the platform fee.
      if (order.escrowStatus === 'held' && order.helperId) {
        const { platformFeePercent } = await getSettings();
        await releaseEscrow(order.helperId, order.escrowCents, platformFeePercent, { orderId: order._id }, session);
        order.escrowStatus = 'released';
      }

      order.status = 'verified';
      order.verifiedAt = new Date();
      await order.save({ session });
      result = order;
    });

    if (result && result.helperId) {
      const seeker = await User.findById(req.userId).select('name');
      await notify({
        userId: result.helperId,
        actorId: req.userId,
        type: 'order_verified',
        title: `${seeker?.name || 'The seeker'} verified your work on "${result.title}" — payment released`,
        link: `/orders/${result._id}`,
        orderId: result._id,
      });
    }

    return res.json({ order: result });
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  } finally {
    session.endSession();
  }
});

// POST /api/orders/:id/cancel — Seeker cancels an open order.
// Refunds the escrowed budget back to the Seeker's wallet in the same transaction.
router.post('/:id/cancel', requireAuth, async (req, res, next) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid order id' });

  const session = await mongoose.startSession();
  try {
    let pendingBids = [];
    let order;
    await session.withTransaction(async () => {
      order = await Order.findById(id).session(session);
      if (!order) throw Object.assign(new Error('Order not found'), { status: 404 });
      if (order.seekerId.toString() !== req.userId) {
        throw Object.assign(new Error('Only the Seeker can cancel this order'), { status: 403 });
      }
      if (order.status !== 'open') {
        throw Object.assign(new Error(`Order is ${order.status}; only open orders can be cancelled`), { status: 409 });
      }

      // Capture pending bidders before flipping them — we need their helperIds to notify.
      pendingBids = await Bid.find({ orderId: order._id, status: 'pending' }).select('helperId').session(session);

      // Refund the held budget to the Seeker.
      if (order.escrowStatus === 'held' && order.escrowCents > 0) {
        await credit(order.seekerId, order.escrowCents, { type: 'refund', orderId: order._id }, session);
        order.escrowStatus = 'refunded';
      }

      order.status = 'cancelled';
      await order.save({ session });
      await Bid.updateMany(
        { orderId: order._id, status: 'pending' },
        { $set: { status: 'rejected' } },
        { session }
      );
    });

    const seeker = await User.findById(req.userId).select('name');
    for (const b of pendingBids) {
      await notify({
        userId: b.helperId,
        actorId: req.userId,
        type: 'order_cancelled',
        title: `${seeker?.name || 'The seeker'} cancelled "${order.title}"`,
        link: `/orders/${order._id}`,
        orderId: order._id,
      });
    }

    return res.json({ order });
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  } finally {
    session.endSession();
  }
});

// GET /api/orders/:id — order detail. Public, but bids are only visible
// to the seeker (all) or the authenticated bidder (their own).
// Declared LAST so that literal segments above (/mine, /:id/complete, …) take precedence.
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid order id' });

    const order = await Order.findById(id)
      .populate('seekerId', 'name avatarUrl location bio')
      .populate('helperId', 'name avatarUrl location bio');
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const isSeeker = req.userId && order.seekerId._id.toString() === req.userId;

    let bids = [];
    if (req.userId) {
      const bidQuery = isSeeker ? { orderId: id } : { orderId: id, helperId: req.userId };
      bids = await Bid.find(bidQuery)
        .sort({ createdAt: -1 })
        .populate('helperId', 'name avatarUrl location bio');
    }

    const reviews = await Review.find({ orderId: id })
      .sort({ createdAt: -1 })
      .populate('reviewerId', 'name avatarUrl designation');

    // The delivery/revision timeline is private to the two parties on the order.
    const isAssignedHelper = req.userId && order.helperId && order.helperId._id.toString() === req.userId;
    let submissions = [];
    if (isSeeker || isAssignedHelper) {
      submissions = await Submission.find({ orderId: id })
        .sort({ createdAt: 1 })
        .populate('authorId', 'name avatarUrl');
    }

    return res.json({ order, bids, reviews, submissions, viewerIsSeeker: isSeeker });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
