import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Money } from '../context/CurrencyContext';
import { fromCents } from '../lib/money';

// Initialise once at module level so the object isn't re-created on renders.
const stripePromise = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY
  ? loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY)
  : null;

const CARD_OPTS = {
  style: {
    base: {
      fontSize: '15px',
      color: '#212529',
      fontFamily: 'Inter, system-ui, sans-serif',
      '::placeholder': { color: '#adb5bd' },
    },
    invalid: { color: '#dc3545' },
  },
};

const TYPE_LABELS = {
  deposit:         'Deposit',
  withdrawal:      'Withdrawal',
  escrow_hold:     'Escrow held',
  escrow_release:  'Payment received',
  platform_fee:    'Platform fee',
  refund:          'Refund',
};

export default function Wallet() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [wallet, setWallet]   = useState(null);
  const [txns, setTxns]       = useState([]);
  const [page, setPage]       = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError]     = useState(null);
  const [banner, setBanner]   = useState(null); // { type: 'success'|'warning', msg }

  const loadWallet = useCallback(async () => {
    try {
      const data = await api('/wallet');
      setWallet(data);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadTxns = useCallback(async (p = 1) => {
    try {
      const data = await api(`/wallet/transactions?page=${p}`);
      setTxns((prev) => (p === 1 ? data.transactions : [...prev, ...data.transactions]));
      setHasMore(data.hasMore);
      setPage(data.page);
    } catch {}
  }, []);

  useEffect(() => {
    loadWallet();
    loadTxns(1);
  }, [loadWallet, loadTxns]);

  // Handle return from Stripe Connect onboarding
  useEffect(() => {
    const param = searchParams.get('stripe');
    if (!param) return;
    setSearchParams({}, { replace: true });

    if (param === 'connected') {
      api('/wallet/connect/status')
        .then(({ onboarded }) => {
          if (onboarded) {
            setBanner({ type: 'success', msg: 'Stripe account connected! You can now withdraw your earnings.' });
            loadWallet();
          } else {
            setBanner({ type: 'warning', msg: 'Stripe onboarding incomplete. Please try connecting again.' });
          }
        })
        .catch(() => {});
    } else if (param === 'refresh') {
      setBanner({ type: 'warning', msg: 'Onboarding link expired. Click "Connect Stripe Account" to try again.' });
    }
  }, [searchParams, setSearchParams, loadWallet]);

  function refreshAll() {
    loadWallet();
    loadTxns(1);
  }

  if (!user) return null;
  if (error && !wallet) return <div className="page-container"><div className="alert alert-danger">{error}</div></div>;

  const balanceUsd = wallet ? fromCents(wallet.balanceCents) : 0;

  return (
    <div className="page-container" style={{ maxWidth: 860 }}>
      <h1 className="section-title fontInter">Wallet</h1>
      <p className="section-sub">Add funds to hire helpers, and withdraw what you earn.</p>

      {banner && (
        <div className={`alert alert-${banner.type} d-flex align-items-center gap-2 mb-3`}>
          <i className={`bi ${banner.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'}`}></i>
          {banner.msg}
        </div>
      )}

      <div className="bg-dark text-white rounded-3 p-4 mb-4">
        <div className="text-white-50 small">Available balance</div>
        <div style={{ fontSize: '2.2rem', fontWeight: 700 }}>
          {wallet ? <Money usd={balanceUsd} /> : '—'}
        </div>
      </div>

      <div className="row g-4">
        <div className="col-md-6">
          {stripePromise ? (
            <Elements stripe={stripePromise}>
              <DepositForm onDone={refreshAll} />
            </Elements>
          ) : (
            <div className="bg-white border rounded-3 p-4">
              <h5 className="fw-bold mb-1">Add funds</h5>
              <div className="alert alert-warning mb-0">
                Stripe is not configured.
                Add <code>VITE_STRIPE_PUBLISHABLE_KEY</code> to <code>client/.env</code> to enable deposits.
              </div>
            </div>
          )}
        </div>
        <div className="col-md-6">
          <WithdrawForm
            balanceUsd={balanceUsd}
            minWithdrawal={wallet?.minWithdrawalAmount ?? 0}
            stripeOnboarded={wallet?.stripeOnboarded || false}
            onDone={refreshAll}
          />
        </div>
      </div>

      <h3 className="fontInter fw-bold mt-5">Transaction history</h3>
      {txns.length === 0 ? (
        <div className="empty-card mt-3">
          <h3>No transactions yet</h3>
          <p>Deposits, escrow holds, payouts, and earnings will show up here.</p>
        </div>
      ) : (
        <div className="bg-white border rounded-3 mt-3">
          {txns.map((t) => {
            const usd = fromCents(t.amountCents);
            const pos = t.amountCents >= 0;
            return (
              <div key={t._id} className="d-flex justify-content-between align-items-center p-3 border-bottom">
                <div>
                  <div className="fw-semibold">{TYPE_LABELS[t.type] || t.type}</div>
                  <div className="tiny text-muted">
                    {new Date(t.createdAt).toLocaleString()}
                    {t.orderId?.title ? ` · ${t.orderId.title}` : ''}
                    {t.meta?.brand && t.meta?.last4 ? ` · ${t.meta.brand} ••••${t.meta.last4}` : ''}
                    {t.meta?.destination ? ` · to ${t.meta.destination}` : ''}
                  </div>
                </div>
                <div className={`fw-bold ${pos ? 'text-success' : 'text-danger'}`}>
                  {pos ? '+' : '−'}<Money usd={Math.abs(usd)} />
                </div>
              </div>
            );
          })}
          {hasMore && (
            <div className="p-3 text-center">
              <button className="btn btn-outline-dark btn-sm" onClick={() => loadTxns(page + 1)}>
                Load more
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Deposit form (Stripe Elements, two-step) ────────────────────────────────

function DepositForm({ onDone }) {
  const stripe   = useStripe();
  const elements = useElements();
  const [amount, setAmount]         = useState('');
  const [step, setStep]             = useState('amount'); // 'amount' | 'card'
  const [intentData, setIntentData] = useState(null);    // { clientSecret, amountCents }
  const [error, setError]           = useState(null);
  const [msg, setMsg]               = useState(null);
  const [busy, setBusy]             = useState(false);

  // Step 1: ask the server to create a PaymentIntent
  async function onGetIntent(e) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    setBusy(true);
    try {
      const data = await api('/wallet/deposit/intent', {
        method: 'POST',
        body: { amount: Number(amount) },
      });
      setIntentData({ clientSecret: data.clientSecret, amountCents: data.amountCents });
      setStep('card');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // Step 2: confirm payment via Stripe.js, then tell the server to credit the wallet
  async function onConfirm(e) {
    e.preventDefault();
    if (!stripe || !elements || !intentData) return;
    setError(null);
    setBusy(true);
    try {
      const { error: stripeErr, paymentIntent } = await stripe.confirmCardPayment(
        intentData.clientSecret,
        { payment_method: { card: elements.getElement(CardElement) } }
      );
      if (stripeErr) {
        setError(stripeErr.message);
        return;
      }
      await api('/wallet/deposit/confirm', {
        method: 'POST',
        body: { paymentIntentId: paymentIntent.id, amountCents: intentData.amountCents },
      });
      setMsg(`$${Number(amount).toFixed(2)} deposited successfully.`);
      setAmount('');
      setIntentData(null);
      setStep('amount');
      await onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function onBack() {
    setStep('amount');
    setIntentData(null);
    setError(null);
  }

  return (
    <div className="bg-white border rounded-3 p-4 h-100">
      <h5 className="fw-bold mb-1">Add funds</h5>
      <p className="tiny text-muted">Charged in USD — your card issuer handles currency conversion.</p>

      {step === 'amount' ? (
        <form onSubmit={onGetIntent}>
          <div className="mb-3">
            <label className="form-label fw-semibold">Amount (USD)</label>
            <input
              type="number" min="1" step="0.01" className="form-control"
              value={amount} onChange={(e) => setAmount(e.target.value)}
              required placeholder="50.00"
            />
          </div>
          {error && <div className="alert alert-danger py-2">{error}</div>}
          {msg   && <div className="alert alert-success py-2">{msg}</div>}
          <button type="submit" disabled={busy || !amount} className="btn blackBtn w-100">
            {busy ? 'Loading…' : 'Continue to payment'}
          </button>
        </form>
      ) : (
        <form onSubmit={onConfirm}>
          <div className="mb-3">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <label className="form-label fw-semibold mb-0">Card details</label>
              <button type="button" onClick={onBack} className="btn btn-link btn-sm p-0 text-muted" style={{ fontSize: 13 }}>
                ← Change amount
              </button>
            </div>
            <div className="form-control" style={{ padding: '10px 12px', height: 'auto' }}>
              <CardElement options={CARD_OPTS} />
            </div>
            <div className="tiny text-muted mt-1">
              Test card: <code>4242 4242 4242 4242</code> · any future expiry · any 3-digit CVC
            </div>
          </div>
          {error && <div className="alert alert-danger py-2">{error}</div>}
          <button type="submit" disabled={busy || !stripe} className="btn blackBtn w-100">
            {busy ? 'Processing…' : `Pay $${Number(amount).toFixed(2)}`}
          </button>
        </form>
      )}
    </div>
  );
}

// ─── Withdraw form (Stripe Connect) ─────────────────────────────────────────

function WithdrawForm({ balanceUsd, minWithdrawal, stripeOnboarded, onDone }) {
  const [amount, setAmount] = useState('');
  const [error, setError]   = useState(null);
  const [msg, setMsg]       = useState(null);
  const [busy, setBusy]     = useState(false);

  async function onConnect() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await api('/wallet/connect/start', { method: 'POST' });
      window.location.href = url;
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    setBusy(true);
    try {
      await api('/wallet/withdraw', {
        method: 'POST',
        body: { amount: Number(amount) },
      });
      setMsg(`Withdrawal of $${Number(amount).toFixed(2)} sent to your Stripe account.`);
      setAmount('');
      await onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-white border rounded-3 p-4 h-100">
      <h5 className="fw-bold mb-1">Withdraw</h5>
      <p className="tiny text-muted">
        Minimum ${Number(minWithdrawal).toFixed(2)} · Available: ${Number(balanceUsd).toFixed(2)}
      </p>

      {!stripeOnboarded ? (
        <>
          <p className="small text-muted mb-3">
            Connect a Stripe account to receive your earnings directly to your bank.
            Stripe Express is available in 40+ countries.
          </p>
          {error && <div className="alert alert-danger py-2">{error}</div>}
          <button onClick={onConnect} disabled={busy} className="btn btn-outline-dark w-100">
            <i className="bi bi-credit-card-2-front me-2"></i>
            {busy ? 'Redirecting to Stripe…' : 'Connect Stripe Account'}
          </button>
        </>
      ) : (
        <form onSubmit={onSubmit}>
          <div className="mb-3">
            <label className="form-label fw-semibold">Amount (USD)</label>
            <input
              type="number" min="0" step="0.01" className="form-control"
              value={amount} onChange={(e) => setAmount(e.target.value)}
              required placeholder="20.00"
            />
          </div>
          <div className="mb-3 d-flex align-items-center gap-2">
            <i className="bi bi-check-circle-fill text-success"></i>
            <span className="small text-success fw-semibold">Stripe account connected</span>
          </div>
          {error && <div className="alert alert-danger py-2">{error}</div>}
          {msg   && <div className="alert alert-success py-2">{msg}</div>}
          <button type="submit" disabled={busy || balanceUsd <= 0} className="btn btn-outline-dark w-100">
            {busy ? 'Processing…' : 'Withdraw to Stripe'}
          </button>
        </form>
      )}
    </div>
  );
}
