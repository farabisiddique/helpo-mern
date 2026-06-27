const mongoose = require('mongoose');

const ORDER_STATUSES = ['open', 'in_progress', 'completed', 'verified', 'cancelled'];

const orderSchema = new mongoose.Schema(
  {
    seekerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    helperId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    acceptedBidId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bid', default: null },

    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: String, default: '', trim: true },
    maxCommission: { type: Number, required: true, min: 0 },
    agreedCommission: { type: Number, default: null },

    status: { type: String, enum: ORDER_STATUSES, default: 'open', index: true },
    completedAt: { type: Date, default: null },
    verifiedAt: { type: Date, default: null },

    // Escrow: when a bid is accepted the agreed commission is debited from the
    // seeker's wallet and held against this order (in USD cents), then released
    // to the helper (minus the platform fee) when the seeker verifies.
    escrowCents: { type: Number, default: 0 },
    escrowStatus: { type: String, enum: ['none', 'held', 'released', 'refunded'], default: 'none' },
  },
  { timestamps: true }
);

orderSchema.statics.STATUSES = ORDER_STATUSES;

module.exports = mongoose.model('Order', orderSchema);
