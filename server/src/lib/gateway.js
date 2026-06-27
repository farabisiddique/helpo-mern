/**
 * Swappable payment gateway — now backed by Stripe.
 *
 * Deposits use Stripe Payment Intents (two-step):
 *   1. createPaymentIntent  → server creates the intent, returns clientSecret to browser
 *   2. charge               → browser confirms with Stripe.js, then calls our server to
 *                             verify the PaymentIntent and credit the wallet
 *
 * Withdrawals use Stripe Connect (Express accounts):
 *   - createConnectAccount  → create an Express account for a helper
 *   - createAccountLink     → generate the onboarding URL
 *   - getConnectAccountStatus → poll whether onboarding is complete
 *   - payout                → transfer from platform balance to the connected account
 *
 * Set STRIPE_SECRET_KEY in server/.env (sk_test_… for development).
 * Publishable key goes in client/.env as VITE_STRIPE_PUBLISHABLE_KEY.
 */
const Stripe = require('stripe');

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw Object.assign(
      new Error('Payment gateway is not configured. Set STRIPE_SECRET_KEY in server/.env.'),
      { status: 503, code: 'gateway_not_configured' }
    );
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2024-06-20' });
}

function gatewayErr(msg, status = 502, code = 'gateway_error') {
  return Object.assign(new Error(msg), { status, code });
}

// ─── Deposits ───────────────────────────────────────────────────────────────

/**
 * Step 1: create a PaymentIntent and return the clientSecret to the browser.
 * The browser then calls stripe.confirmCardPayment(clientSecret) via Stripe.js.
 */
async function createPaymentIntent({ amountCents }) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw gatewayErr('Invalid deposit amount.', 400, 'amount_invalid');
  }
  const stripe = getStripe();
  const pi = await stripe.paymentIntents.create({
    amount: amountCents,
    currency: 'usd',
    payment_method_types: ['card'],
  });
  return { clientSecret: pi.client_secret, paymentIntentId: pi.id };
}

/**
 * Step 2: verify the completed PaymentIntent AFTER the browser has confirmed it.
 * Returns card metadata (last4, brand) for the ledger entry.
 */
async function charge({ paymentIntentId, amountCents }) {
  if (!paymentIntentId) throw gatewayErr('paymentIntentId required.', 400, 'missing_intent');
  const stripe = getStripe();
  const pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
    expand: ['latest_charge'],
  });
  if (pi.status !== 'succeeded') {
    throw gatewayErr(
      pi.last_payment_error?.message || 'Payment was not completed.',
      402,
      'payment_not_completed'
    );
  }
  if (pi.amount !== amountCents) {
    throw gatewayErr('Amount mismatch — please retry.', 400, 'amount_mismatch');
  }
  const card = pi.latest_charge?.payment_method_details?.card;
  return {
    providerRef: pi.id,
    last4: card?.last4 || '****',
    brand: card?.brand || 'card',
  };
}

// ─── Stripe Connect (withdrawals) ───────────────────────────────────────────

/** Create a Stripe Connect Express account for a helper. */
async function createConnectAccount({ email }) {
  const stripe = getStripe();
  const account = await stripe.accounts.create({
    type: 'express',
    email,
    capabilities: { transfers: { requested: true } },
  });
  return { accountId: account.id };
}

/** Generate an onboarding link for an existing Connect account. */
async function createAccountLink({ accountId, returnUrl, refreshUrl }) {
  const stripe = getStripe();
  const link = await stripe.accountLinks.create({
    account: accountId,
    return_url: returnUrl,
    refresh_url: refreshUrl,
    type: 'account_onboarding',
  });
  return { url: link.url };
}

/** Check whether a Connect account has completed onboarding. */
async function getConnectAccountStatus({ accountId }) {
  const stripe = getStripe();
  const account = await stripe.accounts.retrieve(accountId);
  const onboarded =
    account.details_submitted &&
    (!account.requirements?.currently_due || account.requirements.currently_due.length === 0);
  return { onboarded: !!onboarded };
}

/**
 * Transfer earnings from the platform's Stripe balance to a helper's
 * connected Express account. Requires the helper to have completed onboarding.
 */
async function payout({ amountCents, stripeAccountId }) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw gatewayErr('Invalid payout amount.', 400, 'amount_invalid');
  }
  if (!stripeAccountId) {
    throw gatewayErr(
      'No connected Stripe account. Please connect your Stripe account first.',
      400,
      'no_stripe_account'
    );
  }
  const stripe = getStripe();
  const transfer = await stripe.transfers.create({
    amount: amountCents,
    currency: 'usd',
    destination: stripeAccountId,
  });
  return { providerRef: transfer.id };
}

module.exports = {
  createPaymentIntent,
  charge,
  createConnectAccount,
  createAccountLink,
  getConnectAccountStatus,
  payout,
};
