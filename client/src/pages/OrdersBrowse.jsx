import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { Money } from '../context/CurrencyContext';

const SORT_OPTIONS = [
  { value: 'newest',    label: 'Newest first' },
  { value: 'priceAsc',  label: 'Price: low → high' },
  { value: 'priceDesc', label: 'Price: high → low' },
];

export default function OrdersBrowse() {
  const [params, setParams] = useSearchParams();

  // Local form state mirrors URL params; URL is the source of truth.
  const [form, setForm] = useState(() => paramsToForm(params));
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  // Whenever URL params change, refetch.
  useEffect(() => {
    setOrders(null);
    setError(null);
    const qs = params.toString();
    api(`/orders${qs ? `?${qs}` : ''}`, { auth: true })
      .then((data) => setOrders(data.orders))
      .catch((e) => setError(e.message));
  }, [params]);

  // Sync form state when URL params change (e.g. user clicks the hero search bar).
  useEffect(() => { setForm(paramsToForm(params)); }, [params]);

  function applyFilters(e) {
    e?.preventDefault?.();
    const next = formToParams(form);
    setParams(next, { replace: false });
  }
  function clearFilters() {
    setParams({});
  }

  return (
    <div className="page-container">
      <div className="row align-items-end g-2 mb-2">
        <div className="col-md">
          <h1 className="section-title fontInter mb-0">Browse open orders</h1>
          <p className="section-sub mb-0">Find requests you can help with and place a bid.</p>
        </div>
      </div>

      <form onSubmit={applyFilters} className="bg-white border rounded-3 p-3 mb-4">
        <div className="row g-2">
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Search</label>
            <input
              type="text"
              className="form-control"
              placeholder="title or description…"
              value={form.q}
              onChange={(e) => setForm((f) => ({ ...f, q: e.target.value }))}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Category</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. errands"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Location</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. Boston"
              value={form.location}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
            />
          </div>
          <div className="col-md-1">
            <label className="form-label small fw-semibold">Min $</label>
            <input
              type="number"
              className="form-control"
              min="0"
              value={form.minPrice}
              onChange={(e) => setForm((f) => ({ ...f, minPrice: e.target.value }))}
            />
          </div>
          <div className="col-md-1">
            <label className="form-label small fw-semibold">Max $</label>
            <input
              type="number"
              className="form-control"
              min="0"
              value={form.maxPrice}
              onChange={(e) => setForm((f) => ({ ...f, maxPrice: e.target.value }))}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Sort</label>
            <select
              className="form-select"
              value={form.sort}
              onChange={(e) => setForm((f) => ({ ...f, sort: e.target.value }))}
            >
              {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>
        <div className="d-flex gap-2 mt-3">
          <button type="submit" className="btn blackBtn btn-sm">Apply filters</button>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={clearFilters}>
            Clear
          </button>
          <span className="ms-auto small text-muted align-self-center">
            {orders ? `${orders.length} result${orders.length === 1 ? '' : 's'}` : ''}
          </span>
        </div>
      </form>

      {error && <div className="alert alert-danger">{error}</div>}
      {!orders && !error && <p className="text-muted">Loading…</p>}

      {orders && orders.length === 0 && (
        <div className="empty-card">
          <h3>No matching orders</h3>
          <p>Try fewer filters, or <Link to="/orders/new">post your own request</Link>.</p>
        </div>
      )}

      {orders && orders.length > 0 && (
        <div className="row g-3">
          {orders.map((o) => (
            <div key={o._id} className="col-md-6 col-lg-4">
              <Link to={`/orders/${o._id}`} className="order-card h-100 d-flex flex-column">
                <div className="d-flex align-items-center gap-2 mb-2">
                  <div
                    className="rounded-circle bg-dark text-white d-flex align-items-center justify-content-center"
                    style={{ width: 36, height: 36, fontSize: 14, fontWeight: 600 }}
                  >
                    {(o.seekerId?.name || '?').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="small">
                    <div className="fw-semibold">{o.seekerId?.name || 'Unknown'}</div>
                    {o.seekerId?.location && <div className="text-muted">{o.seekerId.location}</div>}
                  </div>
                </div>
                <h5 className="fw-bold mb-2">{o.title}</h5>
                {o.category && <span className="badge bg-light text-dark mb-2 align-self-start">{o.category}</span>}
                <p className="text-muted small mb-3" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {o.description}
                </p>
                <div className="mt-auto d-flex justify-content-between align-items-center small">
                  <span className="text-muted">Max commission</span>
                  <strong><Money usd={o.maxCommission} /></strong>
                </div>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function paramsToForm(params) {
  return {
    q: params.get('q') || '',
    category: params.get('category') || '',
    location: params.get('location') || '',
    minPrice: params.get('minPrice') || '',
    maxPrice: params.get('maxPrice') || '',
    sort: params.get('sort') || 'newest',
  };
}

function formToParams(form) {
  const out = {};
  for (const [k, v] of Object.entries(form)) {
    if (v && !(k === 'sort' && v === 'newest')) out[k] = v;
  }
  return out;
}
