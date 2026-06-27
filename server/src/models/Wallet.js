const mongoose = require('mongoose');

/**
 * One wallet per user. Holds the spendable balance in INTEGER USD cents.
 * The authoritative history lives in WalletTransaction; this doc is the fast
 * running balance, mutated only through lib/wallet.js inside a Mongo session.
 *
 * Escrowed funds are NOT held here — when a seeker accepts a bid the amount is
 * debited from `availableCents` and tracked on the Order (escrowCents /
 * escrowStatus) until release on verification.
 */
const walletSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    availableCents: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Wallet', walletSchema);
