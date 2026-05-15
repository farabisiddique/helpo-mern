const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Bid = require('../models/Bid');
const Review = require('../models/Review');
const User = require('../models/User');
const requireAuth = require('../middleware/requireAuth');
const optionalAuth = require('../middleware/optionalAuth');
const { notify } = require('../lib/notifications');

const router = express.Router();

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}
function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

// POST /api/orders — create a new Order
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { title, description, category, maxCommission } = req.body || {};

    if (!title || !description || maxCommission === undefined) {
      return res.status(400).json({ error: 'title, description, and maxCommission are required' });
    }
    const fee = Number(maxCommission);
    if (!Number.isFinite(fee) || fee < 0) {
      return res.status(400).json({ error: 'maxCommission must be a non-negative number' });
    }

    const order = await Order.create({
      seekerId: req.userId,
      title,
      description,
      category: category || '',
      maxCommission: fee,
    });
    return res.status(201).json({ order });
  } catch (err) {
    next(err);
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

// POST /api/orders/:id/complete — Helper marks order completed
router.post('/:id/complete', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid order id' });

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (!order.helperId || order.helperId.toString() !== req.userId) {
      return res.status(403).json({ error: 'Only the assigned Helper can mark this order complete' });
    }
    if (order.status !== 'in_progress') {
      return res.status(409).json({ error: `Order is ${order.status}; only in_progress orders can be completed` });
    }

    order.status = 'completed';
    order.completedAt = new Date();
    await order.save();

    const helper = await User.findById(req.userId).select('name');
    await notify({
      userId: order.seekerId,
      actorId: req.userId,
      type: 'order_completed',
      title: `${helper?.name || 'The helper'} marked "${order.title}" as completed — ready to verify`,
      link: `/orders/${order._id}`,
      orderId: order._id,
    });

    return res.json({ order });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/verify — Seeker verifies completion
router.post('/:id/verify', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid order id' });

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.seekerId.toString() !== req.userId) {
      return res.status(403).json({ error: 'Only the Seeker can verify this order' });
    }
    if (order.status !== 'completed') {
      return res.status(409).json({ error: `Order is ${order.status}; only completed orders can be verified` });
    }

    // TODO(wallet): release escrowed funds inside this transition.
    order.status = 'verified';
    order.verifiedAt = new Date();
    await order.save();

    if (order.helperId) {
      const seeker = await User.findById(req.userId).select('name');
      await notify({
        userId: order.helperId,
        actorId: req.userId,
        type: 'order_verified',
        title: `${seeker?.name || 'The seeker'} verified your work on "${order.title}"`,
        link: `/orders/${order._id}`,
        orderId: order._id,
      });
    }

    return res.json({ order });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/cancel — Seeker cancels an open order
router.post('/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid order id' });

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.seekerId.toString() !== req.userId) {
      return res.status(403).json({ error: 'Only the Seeker can cancel this order' });
    }
    if (order.status !== 'open') {
      return res.status(409).json({ error: `Order is ${order.status}; only open orders can be cancelled` });
    }

    // Notify pending bidders before we flip them — we still need their helperIds
    const pendingBids = await Bid.find({ orderId: order._id, status: 'pending' }).select('helperId');

    order.status = 'cancelled';
    await order.save();
    await Bid.updateMany({ orderId: order._id, status: 'pending' }, { $set: { status: 'rejected' } });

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
    next(err);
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

    return res.json({ order, bids, reviews, viewerIsSeeker: isSeeker });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
