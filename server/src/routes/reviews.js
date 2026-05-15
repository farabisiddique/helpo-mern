const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Review = require('../models/Review');
const User = require('../models/User');
const requireAuth = require('../middleware/requireAuth');
const { notify } = require('../lib/notifications');

const router = express.Router();

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// PUBLIC — recent high-rated reviews for the home-page testimonials.
// No auth required: these are intended to be visible to logged-out visitors.
router.get('/reviews/featured', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 6, 1), 20);
    const reviews = await Review.find({ rating: { $gte: 4 }, text: { $ne: '' } })
      .sort({ rating: -1, createdAt: -1 })
      .limit(limit)
      .populate('reviewerId', 'name avatarUrl designation')
      .populate('revieweeId', 'name designation');
    return res.json({ reviews });
  } catch (err) {
    next(err);
  }
});

// IMPORTANT: do NOT use `router.use(requireAuth)` here. This router is mounted
// at `/api`, and a router-level middleware would intercept unrelated requests
// (e.g. /api/users/search) and 401 them. Apply requireAuth per-route instead.

// POST /api/orders/:orderId/reviews — leave a review for a verified order.
// Body: { rating, text }. Server determines the reviewee (the other party).
router.post('/orders/:orderId/reviews', requireAuth, async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!isValidObjectId(orderId)) return res.status(400).json({ error: 'Invalid order id' });

    const { rating, text } = req.body || {};
    const r = Number(rating);
    if (!Number.isInteger(r) || r < 1 || r > 5) {
      return res.status(400).json({ error: 'rating must be an integer between 1 and 5' });
    }

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status !== 'verified') {
      return res.status(409).json({ error: 'Reviews can only be left on verified orders' });
    }

    const me = req.userId;
    const seekerId = order.seekerId.toString();
    const helperId = order.helperId ? order.helperId.toString() : null;

    let revieweeId;
    if (me === seekerId) revieweeId = helperId;
    else if (me === helperId) revieweeId = seekerId;
    else return res.status(403).json({ error: 'Only the seeker or helper of this order can review' });

    if (!revieweeId) return res.status(409).json({ error: 'No counterparty to review' });

    try {
      const review = await Review.create({
        orderId,
        reviewerId: me,
        revieweeId,
        rating: r,
        text: text || '',
      });

      const reviewer = await User.findById(me).select('name');
      await notify({
        userId: revieweeId,
        actorId: me,
        type: 'review_received',
        title: `${reviewer?.name || 'Someone'} left you a ${r}-star review on "${order.title}"`,
        link: `/orders/${order._id}`,
        orderId: order._id, reviewId: review._id,
      });

      return res.status(201).json({ review });
    } catch (err) {
      if (err && err.code === 11000) {
        return res.status(409).json({ error: 'You already reviewed this order' });
      }
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

module.exports = router;
