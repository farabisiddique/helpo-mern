import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { Money, useCurrency } from '../context/CurrencyContext';
import { formatMoney, fromCents } from '../lib/money';

export default function OrderNew() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [maxCommission, setMaxCommission] = useState('');
  const [categories, setCategories] = useState(null);
  const [balanceUsd, setBalanceUsd] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const { rates, currency } = useCurrency();

  useEffect(() => {
    // Public endpoint — admin-managed list of categories.
    fetch('/api/categories')
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []))
      .catch(() => setCategories([]));
    // The budget is escrowed from the wallet on posting, so we need the balance.
    api('/wallet')
      .then((d) => setBalanceUsd(fromCents(d.balanceCents)))
      .catch(() => setBalanceUsd(0));
  }, []);

  const budget = Number(maxCommission);
  const hasBudget = Number.isFinite(budget) && budget > 0;
  const overBalance = balanceUsd != null && hasBudget && budget > balanceUsd;
  const noFunds = balanceUsd != null && balanceUsd <= 0;
  const canSubmit = hasBudget && !overBalance && !noFunds && !submitting;

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await api('/orders', {
        method: 'POST',
        body: { title, description, category, maxCommission: Number(maxCommission) },
      });
      navigate(`/orders/${data.order._id}`);
    } catch (err) {
      setError(
        err.code === 'insufficient_funds'
          ? "Your wallet balance can't cover this budget. Add funds or lower the amount."
          : err.message
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-container">
      <h1 className="section-title fontInter">Post a request for help</h1>
      <p className="section-sub">Describe the task and the maximum you'd pay. Your budget is held in escrow from your wallet when you post, and the unused part is refunded once you accept a bid.</p>

      <div style={{ maxWidth: 720 }}>
        {balanceUsd != null && (
          <div className={`alert ${noFunds ? 'alert-warning' : 'alert-light border'} d-flex justify-content-between align-items-center flex-wrap gap-2`}>
            <span>Wallet balance: <strong><Money usd={balanceUsd} /></strong></span>
            <Link to="/wallet" className="btn btn-outline-dark btn-sm">Add funds</Link>
          </div>
        )}
        {noFunds && (
          <div className="alert alert-danger py-2">
            You need funds in your wallet to post a request. <Link to="/wallet">Deposit money</Link> first.
          </div>
        )}
      </div>

      <div className="bg-white border rounded-3 p-4" style={{ maxWidth: 720 }}>
        <form onSubmit={onSubmit}>
          <div className="mb-3">
            <label htmlFor="title" className="form-label fw-semibold">Title</label>
            <input
              id="title"
              type="text"
              className="form-control"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={140}
              placeholder="e.g. Help me move a couch on Saturday"
            />
          </div>

          <div className="mb-3">
            <label htmlFor="category" className="form-label fw-semibold">
              Category <span className="text-muted small">(optional)</span>
            </label>
            <select
              id="category"
              className="form-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={categories === null}
            >
              <option value="">{categories === null ? 'Loading…' : 'Pick a category…'}</option>
              {(categories || []).map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="mb-3">
            <label htmlFor="description" className="form-label fw-semibold">Description</label>
            <textarea
              id="description"
              className="form-control"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              maxLength={5000}
              rows={6}
              placeholder="Be specific — when, where, what's involved, what tools or skills you'd want."
            />
          </div>

          <div className="mb-3">
            <label htmlFor="maxCommission" className="form-label fw-semibold">Maximum commission you'll pay (USD)</label>
            <input
              id="maxCommission"
              type="number"
              min="0"
              max={balanceUsd ?? undefined}
              step="0.01"
              className={`form-control ${overBalance ? 'is-invalid' : ''}`}
              value={maxCommission}
              onChange={(e) => setMaxCommission(e.target.value)}
              required
              placeholder="50.00"
            />
            {overBalance && (
              <div className="invalid-feedback d-block">
                Budget can't exceed your wallet balance (<Money usd={balanceUsd} />). <Link to="/wallet">Add funds</Link> or lower the amount.
              </div>
            )}
            {!overBalance && hasBudget && (
              <div className="form-text">
                <Money usd={budget} /> will be held in escrow when you post.
                {currency !== 'USD' && rates && <> ≈ {formatMoney(budget, currency, rates)} in your currency.</>}
              </div>
            )}
          </div>

          {error && <div className="alert alert-danger py-2">{error}</div>}

          <div className="d-flex gap-2">
            <button type="submit" disabled={!canSubmit} className="btn blackBtn">
              {submitting ? 'Posting…' : 'Post request'}
            </button>
            <button type="button" onClick={() => navigate(-1)} className="btn btn-outline-secondary">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
