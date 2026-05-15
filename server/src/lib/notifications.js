const Notification = require('../models/Notification');

/**
 * Create a notification. Designed to be fire-and-forget from a route handler:
 * if anything goes wrong here, log and swallow rather than failing the parent
 * operation (the bid/order/review write that triggered it has already
 * succeeded by this point).
 *
 * Skips self-notifications (actorId === userId).
 */
async function notify({ userId, actorId, type, title, link = '', orderId = null, bidId = null, reviewId = null }) {
  try {
    if (!userId || !type || !title) return null;
    if (actorId && actorId.toString() === userId.toString()) return null;

    return await Notification.create({
      userId, actorId, type, title, link, orderId, bidId, reviewId,
    });
  } catch (err) {
    console.error('[notify] failed to create notification:', err.message);
    return null;
  }
}

module.exports = { notify };
