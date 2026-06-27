const express = require('express');
const mongoose = require('mongoose');
const WalletTransaction = require('../models/WalletTransaction');
const User = require('../models/User');
const requireAuth = require('../middleware/requireAuth');
const gateway = require('../lib/gateway');
const { getOrCreateWallet, credit, debit } = require('../lib/wallet');
const { getSettings } = require('../lib/settings');
const { toCents } = require('../lib/money');

const router = express.Router();

// GET /api/wallet — balance + withdrawal threshold + Stripe Connect status
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const [wallet, settings, user] = await Promise.all([
      getOrCreateWallet(req.userId),
      getSettings(),
      User.findById(req.userId).select('stripeAccountId stripeOnboarded').lean(),
    ]);
    return res.json({
      balanceCents: wallet.availableCents,
      minWithdrawalAmount: settings.minWithdrawalAmount,
      stripeOnboarded: user?.stripeOnboarded || false,
      stripeAccountId: user?.stripeAccountId || null,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/wallet/transactions — paginated ledger for the logged-in user
router.get('/transactions', requireAuth, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = 20;
    const [transactions, total] = await Promise.all([
      WalletTransaction.find({ userId: req.userId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('orderId', 'title')
        .lean(),
      WalletTransaction.countDocuments({ userId: req.userId }),
    ]);
    return res.json({ transactions, page, total, hasMore: page * limit < total });
  } catch (err) {
    next(err);
  }
});

// ─── Deposits (two-step via Stripe Payment Intents) ─────────────────────────

// POST /api/wallet/deposit/intent
// Step 1: create a Stripe PaymentIntent and return the clientSecret to the browser.
// The browser then calls stripe.confirmCardPayment(clientSecret) via Stripe.js.
router.post('/deposit/intent', requireAuth, async (req, res, next) => {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }
    const amountCents = toCents(amount);
    const data = await gateway.createPaymentIntent({ amountCents });
    return res.json({ ...data, amountCents });
  } catch (err) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  }
});

// POST /api/wallet/deposit/confirm
// Step 2: browser calls this AFTER stripe.confirmCardPayment() succeeds.
// Server verifies the PaymentIntent with Stripe, then credits the wallet.
router.post('/deposit/confirm', requireAuth, async (req, res, next) => {
  try {
    const { paymentIntentId, amountCents } = req.body;
    if (!paymentIntentId || !Number.isInteger(amountCents) || amountCents <= 0) {
      return res.status(400).json({ error: 'paymentIntentId and amountCents are required' });
    }

    const charged = await gateway.charge({ paymentIntentId, amountCents });

    const session = await mongoose.startSession();
    let result;
    try {
      await session.withTransaction(async () => {
        result = await credit(
          req.userId,
          amountCents,
          {
            type: 'deposit',
            providerRef: charged.providerRef,
            meta: { last4: charged.last4, brand: charged.brand },
          },
          session
        );
      });
    } finally {
      session.endSession();
    }

    return res.status(201).json({ balanceCents: result.wallet.availableCents, transaction: result.txn });
  } catch (err) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  }
});

// ─── Stripe Connect (helper payout accounts) ────────────────────────────────

// POST /api/wallet/connect/start
// Creates (or reuses) a Stripe Express account and returns the onboarding URL.
// The browser should redirect to the returned URL.
router.post('/connect/start', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('email stripeAccountId');
    if (!user) return res.status(404).json({ error: 'User not found' });

    let accountId = user.stripeAccountId;
    if (!accountId) {
      const { accountId: newId } = await gateway.createConnectAccount({ email: user.email });
      accountId = newId;
      user.stripeAccountId = accountId;
      await user.save();
    }

    const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
    const { url } = await gateway.createAccountLink({
      accountId,
      returnUrl: `${clientOrigin}/wallet?stripe=connected`,
      refreshUrl: `${clientOrigin}/wallet?stripe=refresh`,
    });

    return res.json({ url });
  } catch (err) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  }
});

// GET /api/wallet/connect/status
// Checks whether the connected account has completed onboarding.
// Called when the user returns from Stripe's onboarding flow.
router.get('/connect/status', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('stripeAccountId stripeOnboarded');
    if (!user?.stripeAccountId) {
      return res.json({ onboarded: false });
    }
    const { onboarded } = await gateway.getConnectAccountStatus({ accountId: user.stripeAccountId });
    if (onboarded && !user.stripeOnboarded) {
      user.stripeOnboarded = true;
      await user.save();
    }
    return res.json({ onboarded: onboarded || !!user.stripeOnboarded });
  } catch (err) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  }
});

// ─── Withdrawals ─────────────────────────────────────────────────────────────

// POST /api/wallet/withdraw — debit wallet + Stripe transfer to connected account.
// Requires the helper to have completed Stripe Connect onboarding.
router.post('/withdraw', requireAuth, async (req, res, next) => {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }

    const [{ minWithdrawalAmount }, user] = await Promise.all([
      getSettings(),
      User.findById(req.userId).select('stripeAccountId stripeOnboarded').lean(),
    ]);

    if (amount < minWithdrawalAmount) {
      return res.status(400).json({
        error: `Minimum withdrawal is $${minWithdrawalAmount}`,
        code: 'below_minimum',
        minWithdrawalAmount,
      });
    }

    if (!user?.stripeAccountId || !user?.stripeOnboarded) {
      return res.status(400).json({
        error: 'Please connect your Stripe account before withdrawing.',
        code: 'no_stripe_account',
      });
    }

    const amountCents = toCents(amount);
    const session = await mongoose.startSession();
    let result;
    try {
      await session.withTransaction(async () => {
        // Debit first — throws insufficient_funds and aborts if balance is too low.
        const debited = await debit(
          req.userId,
          amountCents,
          { type: 'withdrawal', meta: { destination: 'Stripe account' } },
          session
        );
        // Payout to connected account — throws and rolls back the debit if it fails.
        const po = await gateway.payout({ amountCents, stripeAccountId: user.stripeAccountId });
        debited.txn.providerRef = po.providerRef;
        await debited.txn.save({ session });
        result = debited;
      });
    } finally {
      session.endSession();
    }

    return res.json({ balanceCents: result.wallet.availableCents, transaction: result.txn });
  } catch (err) {
    if (err?.status) return res.status(err.status).json({ error: err.message, code: err.code });
    next(err);
  }
});

module.exports = router;
