const mongoose = require('mongoose');

/**
 * Immutable ledger entry. Every balance change writes one of these in the same
 * Mongo session as the balance mutation (see lib/wallet.js).
 *
 * `amountCents` is SIGNED: positive = credit, negative = debit. All amounts are
 * in USD cents (the base currency). `balanceAfterCents` is the user's wallet
 * balance immediately after this entry — null for entries not tied to a user
 * wallet (e.g. `platform_fee`, which is accounting-only and has userId = null).
 *
 * `providerRef` holds the gateway's synthetic reference; `meta` carries
 * non-sensitive details (card last-4, brand, payout destination, fee breakdown).
 * Full card numbers / CVCs are NEVER stored.
 */
const TYPES = ['deposit', 'withdrawal', 'escrow_hold', 'escrow_release', 'platform_fee', 'refund'];

const walletTransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null, index: true },
    type: { type: String, enum: TYPES, required: true, index: true },
    amountCents: { type: Number, required: true },
    balanceAfterCents: { type: Number, default: null },
    currency: { type: String, default: 'USD' },
    providerRef: { type: String, default: null },
    meta: { type: Object, default: {} },
  },
  { timestamps: true }
);

walletTransactionSchema.statics.TYPES = TYPES;

module.exports = mongoose.model('WalletTransaction', walletTransactionSchema);
