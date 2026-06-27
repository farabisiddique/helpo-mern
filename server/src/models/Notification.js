const mongoose = require('mongoose');

const NOTIFICATION_TYPES = [
  'bid_placed',       // -> seeker, when a helper bids on their order
  'bid_accepted',     // -> helper, when their bid is accepted
  'bid_rejected',     // -> helper, when their bid is rejected (incl. siblings on accept)
  'order_completed',  // -> seeker, when the helper marks an order completed
  'work_submitted',   // -> seeker, when the helper submits/re-submits a delivery
  'revision_requested', // -> helper, when the seeker requests changes
  'order_verified',   // -> helper, when the seeker verifies the work
  'order_cancelled',  // -> bidder, when an order they bid on is cancelled
  'review_received',  // -> reviewee, when someone leaves a review
];

const notificationSchema = new mongoose.Schema(
  {
    userId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User',  required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User',  default: null },
    type:    { type: String, enum: NOTIFICATION_TYPES, required: true },
    read:    { type: Boolean, default: false, index: true },

    // Pre-rendered display text — keeps the read endpoint trivial.
    title:   { type: String, required: true },
    // SPA route to navigate to on click (e.g. /orders/<id>).
    link:    { type: String, default: '' },

    // Optional refs for context / future use
    orderId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Order',  default: null },
    bidId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Bid',    default: null },
    reviewId: { type: mongoose.Schema.Types.ObjectId, ref: 'Review', default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

notificationSchema.statics.TYPES = NOTIFICATION_TYPES;

module.exports = mongoose.model('Notification', notificationSchema);
