const mongoose = require('mongoose');

/**
 * A chat thread is anchored to an (order, helper) pair. The seeker is implied
 * by the order — we denormalize it here so listing/authorization queries don't
 * need a join. One helper bidding on one order = exactly one thread.
 *
 * Unread counts are kept here (rather than computed from messages on every
 * read) so the inbox can render fast. They're incremented on send, zeroed when
 * the other side calls /read.
 */
const chatThreadSchema = new mongoose.Schema(
  {
    orderId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    seekerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User',  required: true, index: true },
    helperId: { type: mongoose.Schema.Types.ObjectId, ref: 'User',  required: true, index: true },

    lastMessageAt:       { type: Date, default: null },
    lastMessageText:     { type: String, default: '' },
    lastMessageSenderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    seekerUnread: { type: Number, default: 0 },
    helperUnread: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// One thread per (order, helper). The seeker is always the order's seeker.
chatThreadSchema.index({ orderId: 1, helperId: 1 }, { unique: true });
chatThreadSchema.index({ seekerId: 1, lastMessageAt: -1 });
chatThreadSchema.index({ helperId: 1, lastMessageAt: -1 });

module.exports = mongoose.model('ChatThread', chatThreadSchema);
