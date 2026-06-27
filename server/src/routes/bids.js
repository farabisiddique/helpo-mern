const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Bid = require('../models/Bid');
const User = require('../models/User');
const requireAuth = require('../middleware/requireAuth');
const { notify } = require('../lib/notifications');
const { credit } = require('../lib/wallet');
const { toCents } = require('../lib/money');

const router = express.Router();
// IMPORTANT: do NOT use `router.use(requireAuth)` here. This router is mounted
// at `/api`, and a router-level middleware would intercept unrelated requests
// like /api/users/search and 401 them before they reach the right handler.
// Apply requireAuth per-route instead.

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// POST /api/orders/:orderId/bids — Helper places a bid on an open order
router.post('/orders/:orderId/bids', requireAuth, async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!isValidObjectId(orderId)) return res.status(400).json({ error: 'Invalid order id' });

    const { amount, message } = req.body || {};
    const bidAmount = Number(amount);
    if (!Number.isFinite(bidAmount) || bidAmount < 0) {
      return res.status(400).json({ error: 'amount must be a non-negative number' });
    }

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status !== 'open') return res.status(409).json({ error: `Order is ${order.status}; only open orders accept bids` });
    if (order.seekerId.toString() === req.userId) {
      return res.status(403).json({ error: 'You cannot bid on your own order' });
    }
    if (bidAmount > order.maxCommission) {
      return res.status(400).json({ error: `Bid exceeds the order's max commission of ${order.maxCommission}` });
    }

    try {
      const bid = await Bid.create({
        orderId,
        helperId: req.userId,
        amount: bidAmount,
        message: message || '',
      });

      const helper = await User.findById(req.userId).select('name');
      await notify({
        userId: order.seekerId,
        actorId: req.userId,
        type: 'bid_placed',
        title: `${helper?.name || 'Someone'} placed a bid of $${bidAmount} on "${order.title}"`,
        link: `/orders/${orderId}`,
        orderId, bidId: bid._id,
      });

      return res.status(201).json({ bid });
    } catch (err) {
      // Unique-index violation = pending bid already exists for (order, helper)
      if (err && err.code === 11000) {
        return res.status(409).json({ error: 'You already have a pending bid on this order' });
      }
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

// GET /api/bids/mine — bids I've placed as Helper
router.get('/bids/mine', requireAuth, async (req, res, next) => {
  try {
    const bids = await Bid.find({ helperId: req.userId })
      .sort({ createdAt: -1 })
      .populate({ path: 'orderId', populate: { path: 'seekerId', select: 'name avatarUrl' } });
    return res.json({ bids });
  } catch (err) {
    next(err);
  }
});

// POST /api/bids/:id/accept — Seeker accepts a Bid.
// Atomic: this bid -> accepted, sibling bids -> rejected, order -> in_progress with helperId & agreedCommission.
router.post('/bids/:id/accept', requireAuth, async (req, res, next) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid bid id' });

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const bid = await Bid.findById(id).session(session);
      if (!bid) throw Object.assign(new Error('Bid not found'), { status: 404 });
      if (bid.status !== 'pending') {
        throw Object.assign(new Error(`Bid is ${bid.status}; only pending bids can be accepted`), { status: 409 });
      }

      const order = await Order.findById(bid.orderId).session(session);
      if (!order) throw Object.assign(new Error('Order not found'), { status: 404 });
      if (order.seekerId.toString() !== req.userId) {
        throw Object.assign(new Error('Only the Seeker can accept a bid'), { status: 403 });
      }
      if (order.status !== 'open') {
        throw Object.assign(new Error(`Order is ${order.status}; bids can only be accepted while open`), { status: 409 });
      }

      // 0. Escrow adjustment — the full budget (maxCommission) was already held
      //    in escrow when the order was created. Now that a bid is accepted, the
      //    held amount drops to the agreed bid and the difference is refunded to
      //    the Seeker. This MUST stay in the same session as the bid/order writes
      //    (CLAUDE.md invariant): the money move and the state transition commit
      //    together or not at all.
      const bidCents = toCents(bid.amount);
      if (order.escrowStatus === 'held' && order.escrowCents > bidCents) {
        await credit(order.seekerId, order.escrowCents - bidCents, { type: 'refund', orderId: order._id }, session);
      }

      // 1. Reject all sibling pending bids
      await Bid.updateMany(
        { orderId: order._id, _id: { $ne: bid._id }, status: 'pending' },
        { $set: { status: 'rejected' } },
        { session }
      );

      // 2. Accept this bid
      bid.status = 'accepted';
      await bid.save({ session });

      // 3. Move order to in_progress, bind the agreed commission + helper, and
      //    leave the now-reduced escrow held until verification.
      order.status = 'in_progress';
      order.helperId = bid.helperId;
      order.acceptedBidId = bid._id;
      order.agreedCommission = bid.amount;
      order.escrowCents = bidCents;
      order.escrowStatus = 'held';
      await order.save({ session });

      result = { bid, order };
    });

    // After the transaction commits, fan out notifications.
    if (result) {
      const seeker = await User.findById(req.userId).select('name');
      // Accepted helper
      await notify({
        userId: result.bid.helperId,
        actorId: req.userId,
        type: 'bid_accepted',
        title: `${seeker?.name || 'The seeker'} accepted your bid on "${result.order.title}"`,
        link: `/orders/${result.order._id}`,
        orderId: result.order._id, bidId: result.bid._id,
      });
      // Rejected siblings
      const rejected = await Bid.find({
        orderId: result.order._id,
        _id: { $ne: result.bid._id },
        status: 'rejected',
      }).select('helperId');
      for (const b of rejected) {
        await notify({
          userId: b.helperId,
          actorId: req.userId,
          type: 'bid_rejected',
          title: `Your bid on "${result.order.title}" was not selected`,
          link: `/orders/${result.order._id}`,
          orderId: result.order._id, bidId: b._id,
        });
      }
    }

    return res.json(result);
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  } finally {
    session.endSession();
  }
});

// POST /api/bids/:id/reject — Seeker rejects one specific pending bid
router.post('/bids/:id/reject', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid bid id' });

    const bid = await Bid.findById(id);
    if (!bid) return res.status(404).json({ error: 'Bid not found' });
    if (bid.status !== 'pending') {
      return res.status(409).json({ error: `Bid is ${bid.status}; only pending bids can be rejected` });
    }

    const order = await Order.findById(bid.orderId);
    if (!order || order.seekerId.toString() !== req.userId) {
      return res.status(403).json({ error: 'Only the Seeker can reject a bid' });
    }

    bid.status = 'rejected';
    await bid.save();

    const seeker = await User.findById(req.userId).select('name');
    await notify({
      userId: bid.helperId,
      actorId: req.userId,
      type: 'bid_rejected',
      title: `${seeker?.name || 'The seeker'} rejected your bid on "${order.title}"`,
      link: `/orders/${order._id}`,
      orderId: order._id, bidId: bid._id,
    });

    return res.json({ bid });
  } catch (err) {
    next(err);
  }
});

// POST /api/bids/:id/withdraw — Helper withdraws their own pending bid
router.post('/bids/:id/withdraw', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid bid id' });

    const bid = await Bid.findById(id);
    if (!bid) return res.status(404).json({ error: 'Bid not found' });
    if (bid.helperId.toString() !== req.userId) {
      return res.status(403).json({ error: 'You can only withdraw your own bid' });
    }
    if (bid.status !== 'pending') {
      return res.status(409).json({ error: `Bid is ${bid.status}; only pending bids can be withdrawn` });
    }

    bid.status = 'withdrawn';
    await bid.save();
    return res.json({ bid });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
