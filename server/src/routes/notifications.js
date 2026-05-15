const express = require('express');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// GET /api/notifications — list current user's notifications (most recent first)
//   ?limit=20  default 20, max 100
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId: req.userId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate('actorId', 'name avatarUrl'),
      Notification.countDocuments({ userId: req.userId, read: false }),
    ]);
    return res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

// POST /api/notifications/:id/read — mark one notification as read
router.post('/:id/read', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ error: 'Invalid notification id' });
    const updated = await Notification.findOneAndUpdate(
      { _id: id, userId: req.userId },
      { $set: { read: true } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Notification not found' });
    return res.json({ notification: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/notifications/read-all — mark all my unread notifications as read
router.post('/read-all', requireAuth, async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.userId, read: false },
      { $set: { read: true } }
    );
    return res.json({ modifiedCount: result.modifiedCount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
