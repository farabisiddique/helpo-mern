const express = require('express');
const mongoose = require('mongoose');
const ChatThread = require('../models/ChatThread');
const Message = require('../models/Message');
const Order = require('../models/Order');
const Bid = require('../models/Bid');
const requireAuth = require('../middleware/requireAuth');
const { emitToUser } = require('../lib/socketServer');

const router = express.Router();

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// thread.seekerId/helperId may be either an ObjectId (unpopulated) or a
// populated User document. Pull the id either way.
function idOf(refOrDoc) {
  if (!refOrDoc) return null;
  return String(refOrDoc._id || refOrDoc);
}
function userIsSeekerOf(thread, userId) {
  return idOf(thread.seekerId) === idOf(userId);
}
function userIsHelperOf(thread, userId) {
  return idOf(thread.helperId) === idOf(userId);
}
function userInThread(thread, userId) {
  return userIsSeekerOf(thread, userId) || userIsHelperOf(thread, userId);
}

// ============================================================
// GET /api/chat/threads — inbox listing for the current user
// ============================================================
router.get('/threads', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId;
    const threads = await ChatThread.find({ $or: [{ seekerId: me }, { helperId: me }] })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .limit(100)
      .populate('orderId', 'title status')
      .populate('seekerId', 'name avatarUrl')
      .populate('helperId', 'name avatarUrl')
      .lean();

    const enriched = threads.map((t) => {
      const iAmSeeker = t.seekerId._id.toString() === me;
      const other = iAmSeeker ? t.helperId : t.seekerId;
      const unread = iAmSeeker ? t.seekerUnread : t.helperUnread;
      return {
        id: t._id,
        order: t.orderId
          ? { id: t.orderId._id, title: t.orderId.title, status: t.orderId.status }
          : null,
        other: { id: other._id, name: other.name, avatarUrl: other.avatarUrl },
        myRole: iAmSeeker ? 'seeker' : 'helper',
        lastMessageAt: t.lastMessageAt,
        lastMessageText: t.lastMessageText,
        lastMessageMine: t.lastMessageSenderId?.toString() === me,
        unread,
      };
    });

    return res.json({ threads: enriched });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/chat/unread — quick total for the navbar badge
// ============================================================
router.get('/unread', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId;
    const agg = await ChatThread.aggregate([
      {
        $match: {
          $or: [
            { seekerId: new mongoose.Types.ObjectId(me), seekerUnread: { $gt: 0 } },
            { helperId: new mongoose.Types.ObjectId(me), helperUnread: { $gt: 0 } },
          ],
        },
      },
      {
        $project: {
          mine: {
            $cond: [{ $eq: ['$seekerId', new mongoose.Types.ObjectId(me)] }, '$seekerUnread', '$helperUnread'],
          },
        },
      },
      { $group: { _id: null, total: { $sum: '$mine' }, threads: { $sum: 1 } } },
    ]);
    const row = agg[0] || { total: 0, threads: 0 };
    return res.json({ unread: row.total, unreadThreads: row.threads });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// POST /api/chat/threads — create-or-fetch (idempotent)
// Body: { orderId, helperId? }
//   - Seeker calling: orderId is theirs, helperId is the bidder
//   - Helper calling: orderId is the one they bid on; helperId optional (defaults to me)
// ============================================================
router.post('/threads', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId;
    const { orderId, helperId: bodyHelperId } = req.body || {};
    if (!isValidObjectId(orderId)) return res.status(400).json({ error: 'Invalid orderId' });

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const isSeeker = order.seekerId.toString() === me;
    const helperId = bodyHelperId ? String(bodyHelperId) : (isSeeker ? null : me);
    if (!helperId || !isValidObjectId(helperId)) {
      return res.status(400).json({ error: 'helperId is required' });
    }
    if (helperId === order.seekerId.toString()) {
      return res.status(400).json({ error: "Can't chat with yourself" });
    }

    // Authorization: only the seeker, or a helper who has bid on this order,
    // may open a thread.
    if (!isSeeker) {
      if (helperId !== me) {
        return res.status(403).json({ error: 'Only the order seeker can open a thread on behalf of others' });
      }
    }
    const hasBid = await Bid.exists({ orderId, helperId });
    if (!hasBid) {
      return res.status(403).json({
        error: 'Chat is only available after the helper has placed a bid on this order.',
      });
    }

    // findOneAndUpdate with upsert is the cleanest race-free way to do this:
    // two simultaneous "open chat" clicks both end up with the same thread.
    const thread = await ChatThread.findOneAndUpdate(
      { orderId, helperId },
      { $setOnInsert: { orderId, seekerId: order.seekerId, helperId } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return res.json({ thread: { id: thread._id } });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/chat/threads/:id — thread metadata
// ============================================================
router.get('/threads/:id', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId;
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid thread id' });

    const t = await ChatThread.findById(req.params.id)
      .populate('orderId', 'title status maxCommission agreedCommission')
      .populate('seekerId', 'name avatarUrl designation')
      .populate('helperId', 'name avatarUrl designation');

    if (!t) return res.status(404).json({ error: 'Thread not found' });
    if (!userInThread(t, me)) return res.status(403).json({ error: 'Not a participant' });

    const iAmSeeker = userIsSeekerOf(t, me);
    const other = iAmSeeker ? t.helperId : t.seekerId;
    return res.json({
      thread: {
        id: t._id,
        order: t.orderId,
        other: { id: other._id, name: other.name, avatarUrl: other.avatarUrl, designation: other.designation },
        myRole: iAmSeeker ? 'seeker' : 'helper',
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/chat/threads/:id/messages?before=<id>&limit=50
// ============================================================
router.get('/threads/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId;
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid thread id' });

    const thread = await ChatThread.findById(req.params.id);
    if (!thread) return res.status(404).json({ error: 'Thread not found' });
    if (!userInThread(thread, me)) return res.status(403).json({ error: 'Not a participant' });

    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const filter = { threadId: thread._id };
    if (req.query.before && isValidObjectId(req.query.before)) {
      filter._id = { $lt: new mongoose.Types.ObjectId(req.query.before) };
    }

    const messages = await Message.find(filter).sort({ _id: -1 }).limit(limit).lean();
    // Sort ascending in response so callers can just append.
    messages.reverse();

    return res.json({ messages });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// POST /api/chat/threads/:id/messages — send a message
// Body: { text }
// ============================================================
router.post('/threads/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId;
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid thread id' });

    const text = (req.body?.text || '').trim();
    if (!text) return res.status(400).json({ error: 'Message text is required' });
    if (text.length > 5000) return res.status(400).json({ error: 'Message is too long' });

    const thread = await ChatThread.findById(req.params.id);
    if (!thread) return res.status(404).json({ error: 'Thread not found' });
    if (!userInThread(thread, me)) return res.status(403).json({ error: 'Not a participant' });

    const message = await Message.create({ threadId: thread._id, senderId: me, text });

    // Bump thread metadata + unread for the other side.
    const iAmSeeker = userIsSeekerOf(thread, me);
    thread.lastMessageAt = message.createdAt;
    thread.lastMessageText = text.slice(0, 200);
    thread.lastMessageSenderId = me;
    if (iAmSeeker) thread.helperUnread += 1;
    else           thread.seekerUnread += 1;
    await thread.save();

    const otherId = iAmSeeker ? thread.helperId : thread.seekerId;

    const payload = {
      threadId: thread._id.toString(),
      message: {
        _id: message._id,
        threadId: message.threadId,
        senderId: message.senderId,
        text: message.text,
        createdAt: message.createdAt,
      },
      threadSummary: {
        lastMessageAt: thread.lastMessageAt,
        lastMessageText: thread.lastMessageText,
        lastMessageSenderId: thread.lastMessageSenderId,
        seekerUnread: thread.seekerUnread,
        helperUnread: thread.helperUnread,
      },
    };

    // Deliver to both sides. The sender's other tabs need it too so the inbox
    // sort/preview stays in sync there.
    emitToUser(me, 'message:new', payload);
    emitToUser(otherId.toString(), 'message:new', payload);

    return res.status(201).json({ message: payload.message });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// POST /api/chat/threads/:id/read — mark this thread as read by me
// ============================================================
router.post('/threads/:id/read', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId;
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid thread id' });

    const thread = await ChatThread.findById(req.params.id);
    if (!thread) return res.status(404).json({ error: 'Thread not found' });
    if (!userInThread(thread, me)) return res.status(403).json({ error: 'Not a participant' });

    const iAmSeeker = userIsSeekerOf(thread, me);
    const field = iAmSeeker ? 'seekerUnread' : 'helperUnread';
    if (thread[field] === 0) return res.json({ ok: true });

    thread[field] = 0;
    await thread.save();

    const otherId = iAmSeeker ? thread.helperId : thread.seekerId;
    // Tell the other side so their "delivered" can flip to "read" if we end up
    // displaying that. Also tell our own other tabs to clear the badge.
    emitToUser(me, 'thread:read', { threadId: thread._id.toString(), by: me });
    emitToUser(otherId.toString(), 'thread:read', { threadId: thread._id.toString(), by: me });

    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
