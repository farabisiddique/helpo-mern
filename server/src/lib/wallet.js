/**
 * The ONLY place that mutates wallet balances. Every operation writes a
 * WalletTransaction ledger row and updates Wallet.availableCents atomically.
 *
 * All functions accept a Mongo `session` so callers can compose them inside a
 * larger transaction (e.g. escrow hold lives inside the bid-acceptance
 * transaction in routes/bids.js). Pass a session whenever correctness across
 * multiple writes matters.
 *
 * Amounts are INTEGER USD cents.
 */
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');

async function getOrCreateWallet(userId, session) {
  let wallet = await Wallet.findOne({ userId }).session(session || null);
  if (!wallet) {
    const [created] = await Wallet.create([{ userId, availableCents: 0 }], session ? { session } : undefined);
    wallet = created;
  }
  return wallet;
}

// Apply a signed delta to a user's balance and record a ledger entry.
async function applyDelta(userId, deltaCents, { type, orderId, providerRef, meta } = {}, session) {
  const wallet = await getOrCreateWallet(userId, session);
  const newBalance = wallet.availableCents + deltaCents;
  if (newBalance < 0) {
    throw Object.assign(new Error('Insufficient wallet balance'), {
      status: 402,
      code: 'insufficient_funds',
    });
  }
  wallet.availableCents = newBalance;
  await wallet.save({ session });

  const [txn] = await WalletTransaction.create(
    [{
      userId,
      orderId: orderId || null,
      type,
      amountCents: deltaCents,
      balanceAfterCents: newBalance,
      currency: 'USD',
      providerRef: providerRef || null,
      meta: meta || {},
    }],
    { session }
  );
  return { wallet, txn };
}

function credit(userId, amountCents, opts = {}, session) {
  return applyDelta(userId, Math.abs(amountCents), opts, session);
}

function debit(userId, amountCents, opts = {}, session) {
  return applyDelta(userId, -Math.abs(amountCents), opts, session);
}

// Seeker side of accepting a bid: move the agreed commission out of the wallet
// into escrow. Throws { code:'insufficient_funds' } if the balance can't cover it.
function holdEscrow(seekerId, amountCents, { orderId }, session) {
  return debit(seekerId, amountCents, { type: 'escrow_hold', orderId }, session);
}

// Verification side: pay the helper the gross minus the platform fee, and book
// the fee as an accounting-only ledger row (userId = null). Returns the split.
async function releaseEscrow(helperId, grossCents, feePercent, { orderId }, session) {
  const feeCents = Math.round((grossCents * Number(feePercent || 0)) / 100);
  const netCents = grossCents - feeCents;

  const res = await credit(
    helperId,
    netCents,
    { type: 'escrow_release', orderId, meta: { grossCents, feeCents, feePercent } },
    session
  );

  if (feeCents > 0) {
    await WalletTransaction.create(
      [{
        userId: null,
        orderId: orderId || null,
        type: 'platform_fee',
        amountCents: feeCents,
        balanceAfterCents: null,
        currency: 'USD',
        meta: { grossCents, feePercent },
      }],
      { session }
    );
  }

  return { ...res, feeCents, netCents };
}

module.exports = { getOrCreateWallet, credit, debit, holdEscrow, releaseEscrow };
