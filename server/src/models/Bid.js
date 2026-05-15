const mongoose = require('mongoose');

const BID_STATUSES = ['pending', 'accepted', 'rejected', 'withdrawn'];

const bidSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    helperId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    amount: { type: Number, required: true, min: 0 },
    message: { type: String, default: '', trim: true, maxlength: 2000 },

    status: { type: String, enum: BID_STATUSES, default: 'pending', index: true },
  },
  { timestamps: true }
);

// One pending bid per (order, helper) — a helper can't spam a single order with bids.
bidSchema.index(
  { orderId: 1, helperId: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);

bidSchema.statics.STATUSES = BID_STATUSES;

module.exports = mongoose.model('Bid', bidSchema);
