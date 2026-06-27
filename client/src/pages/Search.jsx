import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { Stars } from '../components/Stars';
import { Money } from '../context/CurrencyContext';

const KINDS = [
  { key: 'orders',  label: 'Orders',  icon: 'receipt'      },
  { key: 'helpers', label: 'Helpers', icon: 'person-badge' },
  { key: 'seekers', label: 'Seekers', icon: 'person-raised-hand' },
];

const ORDER_SORTS = [
  { value: 'newest',    label: 'Newest first' },
  { value: 'oldest',    label: 'Oldest first' },
  { value: 'priceDesc', label: 'Budget: high → low' },
  { value: 'priceAsc',  label: 'Budget: low → high' },
];

const HELPER_SORTS = [
  { value: 'topRated',   label: 'Top rated' },
  { value: 'mostHelped', label: 'Most orders helped' },
  { value: 'newest',     label: 'Newest first' },
];

const SEEKER_SORTS = [
  { value: 'mostPosted', label: 'Most orders posted' },
  { value: 'newest',     label: 'Newest first' },
];

const ORDER_STATUSES = [
  { value: '',            label: 'Any status' },
  { value: 'open',        label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed',   label: 'Completed' },
  { value: 'verified',    label: 'Verified' },
  { value: 'cancelled',   label: 'Cancelled' },
];

const RATING_OPTIONS = [
  { value: '',  label: 'Any rating' },
  { value: '4', label: '4+ stars' },
  { value: '3', label: '3+ stars' },
];

// Keys that belong to specific kinds — used when switching tabs so we drop
// stale params from the URL (e.g. minPrice doesn't make sense on Helpers).
const KIND_KEYS = {
  orders:  ['category', 'location', 'minPrice', 'maxPrice', 'status', 'sort'],
  helpers: ['category', 'skill', 'location', 'minRating', 'minDone', 'sort'],
  seekers: ['location', 'minPosted', 'sort'],
};
const COMMON_KEYS = ['q', 'kind'];

export default function Search() {
  const [params, setParams] = useSearchParams();
  const kind = KINDS.find((k) => k.key === params.get('kind'))?.key || 'helpers';
  const q = params.get('q') || '';

  // Light categories/skills load once for the dropdowns.
  const [categories, setCategories] = useState([]);
  const [skills, setSkills] = useState([]);
  useEffect(() => {
    fetch('/api/categories').then((r) => r.json()).then((d) => setCategories(d.categories || [])).catch(() => {});
    fetch('/api/skills').then((r) => r.json()).then((d) => setSkills(d.skills || [])).catch(() => {});
  }, []);

  function switchKind(nextKind) {
    // Preserve q + new kind; drop everything else (irrelevant filters).
    const next = new URLSearchParams();
    if (q) next.set('q', q);
    next.set('kind', nextKind);
    setParams(next);
  }

  function setQ(nextQ) {
    const next = new URLSearchParams(params);
    if (nextQ) next.set('q', nextQ);
    else next.delete('q');
    setParams(next);
  }

  return (
    <div className="page-container">
      <div className="d-flex flex-column align-items-center mb-3">
        <h1 className="section-title fontInter mb-1">Search HELPO</h1>
        <p className="section-sub mb-3">Orders, helpers, seekers — all in one place.</p>
        <SearchBox value={q} onSubmit={setQ} />
      </div>

      <div className="search-kind-tabs">
        {KINDS.map((k) => (
          <button
            key={k.key}
            type="button"
            className={`search-kind-tab ${kind === k.key ? 'active' : ''}`}
            onClick={() => switchKind(k.key)}
          >
            <i className={`bi bi-${k.icon} me-2`}></i>{k.label}
          </button>
        ))}
      </div>

      {kind === 'orders'  && <OrdersTab  params={params} setParams={setParams} categories={categories} />}
      {kind === 'helpers' && <UsersTab   params={params} setParams={setParams} categories={categories} skills={skills} role="helper" />}
      {kind === 'seekers' && <UsersTab   params={params} setParams={setParams} categories={categories} skills={skills} role="seeker" />}
    </div>
  );
}

function SearchBox({ value, onSubmit }) {
  const [text, setText] = useState(value);
  useEffect(() => { setText(value); }, [value]);
  return (
    <form
      className="d-flex gap-2 w-100"
      style={{ maxWidth: 720 }}
      onSubmit={(e) => { e.preventDefault(); onSubmit(text.trim()); }}
    >
      <input
        type="search"
        className="form-control form-control-lg"
        placeholder="Search for help, helpers, skills, locations…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit" className="btn blackBtn px-4">
        <i className="bi bi-search"></i>
      </button>
    </form>
  );
}

// =====================================================================
// Orders tab
// =====================================================================

function paramsToOrderFilters(params) {
  return {
    category:  params.get('category')  || '',
    location:  params.get('location')  || '',
    minPrice:  params.get('minPrice')  || '',
    maxPrice:  params.get('maxPrice')  || '',
    status:    params.get('status')    || 'open',
    sort:      params.get('sort')      || 'newest',
  };
}

function OrdersTab({ params, setParams, categories }) {
  const [form, setForm] = useState(() => paramsToOrderFilters(params));
  useEffect(() => { setForm(paramsToOrderFilters(params)); }, [params]);

  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  // Build the API querystring from params (server endpoint /api/orders).
  const apiQs = useMemo(() => {
    const out = new URLSearchParams();
    const q = params.get('q'); if (q) out.set('q', q);
    for (const k of KIND_KEYS.orders) {
      const v = params.get(k);
      if (v) out.set(k, v);
    }
    // Server defaults status to "open" if omitted — preserve that behavior
    // unless the user explicitly clears it.
    if (!out.has('status')) out.set('status', form.status || 'open');
    return out.toString();
  }, [params]);  // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setOrders(null);
    setError(null);
    api(`/orders${apiQs ? `?${apiQs}` : ''}`, { auth: false })
      .then((d) => setOrders(d.orders || []))
      .catch((e) => setError(e.message));
  }, [apiQs]);

  function apply(e) {
    e?.preventDefault?.();
    const next = new URLSearchParams();
    if (params.get('q')) next.set('q', params.get('q'));
    next.set('kind', 'orders');
    for (const k of KIND_KEYS.orders) {
      if (form[k] && !(k === 'sort' && form[k] === 'newest') && !(k === 'status' && form[k] === '')) {
        next.set(k, form[k]);
      }
    }
    setParams(next);
  }

  function clear() {
    const next = new URLSearchParams();
    if (params.get('q')) next.set('q', params.get('q'));
    next.set('kind', 'orders');
    setParams(next);
  }

  return (
    <>
      <form onSubmit={apply} className="bg-white border rounded-3 p-3 mb-4">
        <div className="row g-2">
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Category</label>
            <select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Location</label>
            <input className="form-control" placeholder="e.g. Austin" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Min budget</label>
            <input className="form-control" type="number" min="0" placeholder="$" value={form.minPrice} onChange={(e) => setForm({ ...form, minPrice: e.target.value })} />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Max budget</label>
            <input className="form-control" type="number" min="0" placeholder="$" value={form.maxPrice} onChange={(e) => setForm({ ...form, maxPrice: e.target.value })} />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Status</label>
            <select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {ORDER_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Sort</label>
            <select className="form-select" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })}>
              {ORDER_SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
        </div>
        <FilterFooter onClear={clear} resultCount={orders?.length} kind="order" />
      </form>

      {error && <div className="alert alert-danger">{error}</div>}
      {!orders && !error && <p className="text-muted">Loading…</p>}
      {orders && orders.length === 0 && (
        <div className="empty-card"><h3>No orders match</h3><p>Try fewer filters or a broader search.</p></div>
      )}
      {orders && orders.length > 0 && (
        <div className="d-flex flex-column gap-3">
          {orders.map((o) => <OrderRow key={o._id} order={o} />)}
        </div>
      )}
    </>
  );
}

function OrderRow({ order }) {
  return (
    <Link to={`/orders/${order._id}`} className="order-card">
      <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap">
        <h5 className="fw-bold m-0">{order.title}</h5>
        <div className="d-flex gap-2 align-items-center">
          <strong><Money usd={order.maxCommission} /></strong>
          <span className={`status-pill ${order.status}`}>{order.status.replace('_', ' ')}</span>
        </div>
      </div>
      <p className="text-muted small mb-2 mt-2" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
        {order.description}
      </p>
      <div className="tiny text-muted">
        {order.category && <>{order.category} · </>}
        {order.seekerId?.name && <>by {order.seekerId.name}</>}
        {order.seekerId?.location && <> · {order.seekerId.location}</>}
      </div>
    </Link>
  );
}

// =====================================================================
// Helpers / Seekers tab — both use /api/users/search with ?role=
// =====================================================================

function paramsToUserFilters(params, role) {
  return {
    category:    params.get('category')   || '',
    skill:       params.get('skill')      || '',
    location:    params.get('location')   || '',
    minRating:   params.get('minRating')  || '',
    minDone:     params.get('minDone')    || '',
    minPosted:   params.get('minPosted')  || '',
    sort:        params.get('sort')       || (role === 'seeker' ? 'mostPosted' : 'topRated'),
  };
}

function UsersTab({ params, setParams, categories, skills, role }) {
  const [form, setForm] = useState(() => paramsToUserFilters(params, role));
  useEffect(() => { setForm(paramsToUserFilters(params, role)); }, [params, role]);

  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);

  const apiQs = useMemo(() => {
    const out = new URLSearchParams();
    const q = params.get('q'); if (q) out.set('q', q);
    out.set('role', role);
    if (role === 'helper') {
      for (const k of ['category', 'skill', 'location', 'minRating', 'sort']) {
        const v = params.get(k); if (v) out.set(k, v);
      }
      const md = params.get('minDone'); if (md) out.set('minHelpedDone', md);
    } else {
      for (const k of ['location', 'sort']) {
        const v = params.get(k); if (v) out.set(k, v);
      }
      const mp = params.get('minPosted'); if (mp) out.set('minSoughtDone', mp);
    }
    return out.toString();
  }, [params, role]);

  useEffect(() => {
    setUsers(null);
    setError(null);
    api(`/users/search${apiQs ? `?${apiQs}` : ''}`, { auth: false })
      .then((d) => setUsers(d.users || []))
      .catch((e) => setError(e.message));
  }, [apiQs]);

  function apply(e) {
    e?.preventDefault?.();
    const next = new URLSearchParams();
    if (params.get('q')) next.set('q', params.get('q'));
    next.set('kind', role === 'seeker' ? 'seekers' : 'helpers');
    const keys = role === 'seeker' ? ['location', 'minPosted', 'sort'] : ['category', 'skill', 'location', 'minRating', 'minDone', 'sort'];
    const defaultSort = role === 'seeker' ? 'mostPosted' : 'topRated';
    for (const k of keys) {
      if (form[k] && !(k === 'sort' && form[k] === defaultSort)) next.set(k, form[k]);
    }
    setParams(next);
  }

  function clear() {
    const next = new URLSearchParams();
    if (params.get('q')) next.set('q', params.get('q'));
    next.set('kind', role === 'seeker' ? 'seekers' : 'helpers');
    setParams(next);
  }

  return (
    <>
      <form onSubmit={apply} className="bg-white border rounded-3 p-3 mb-4">
        <div className="row g-2">
          {role === 'helper' && (
            <>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Category</label>
                <select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  <option value="">All categories</option>
                  {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
              </div>
              <div className="col-md-2">
                <label className="form-label small fw-semibold">Skill</label>
                <select className="form-select" value={form.skill} onChange={(e) => setForm({ ...form, skill: e.target.value })}>
                  <option value="">Any skill</option>
                  {skills.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
                </select>
              </div>
            </>
          )}
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Location</label>
            <input className="form-control" placeholder="e.g. Austin" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </div>
          {role === 'helper' && (
            <>
              <div className="col-md-2">
                <label className="form-label small fw-semibold">Min rating</label>
                <select className="form-select" value={form.minRating} onChange={(e) => setForm({ ...form, minRating: e.target.value })}>
                  {RATING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="col-md-2">
                <label className="form-label small fw-semibold">Min orders helped</label>
                <input className="form-control" type="number" min="0" placeholder="0" value={form.minDone} onChange={(e) => setForm({ ...form, minDone: e.target.value })} />
              </div>
            </>
          )}
          {role === 'seeker' && (
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Min orders posted</label>
              <input className="form-control" type="number" min="0" placeholder="0" value={form.minPosted} onChange={(e) => setForm({ ...form, minPosted: e.target.value })} />
            </div>
          )}
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Sort</label>
            <select className="form-select" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })}>
              {(role === 'seeker' ? SEEKER_SORTS : HELPER_SORTS).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
        </div>
        <FilterFooter onClear={clear} resultCount={users?.length} kind={role} />
      </form>

      {error && <div className="alert alert-danger">{error}</div>}
      {!users && !error && <p className="text-muted">Loading…</p>}
      {users && users.length === 0 && (
        <div className="empty-card"><h3>No matching {role === 'seeker' ? 'seekers' : 'helpers'}</h3><p>Try fewer filters or a broader search.</p></div>
      )}
      {users && users.length > 0 && (
        <div className="row g-3">
          {users.map((u) => <UserCard key={u.id} user={u} role={role} />)}
        </div>
      )}
    </>
  );
}

function FilterFooter({ onClear, resultCount, kind }) {
  const noun = kind === 'order' ? 'order' : kind === 'seeker' ? 'seeker' : 'helper';
  return (
    <div className="d-flex gap-2 mt-3 align-items-center">
      <button type="submit" className="btn blackBtn btn-sm">Apply filters</button>
      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onClear}>Clear</button>
      <span className="ms-auto small text-muted">
        {resultCount != null ? `${resultCount} ${noun}${resultCount === 1 ? '' : 's'}` : ''}
      </span>
    </div>
  );
}

function UserCard({ user, role }) {
  const initials = (user.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('') || '?';
  return (
    <div className="col-md-6 col-lg-4">
      <Link to={`/users/${user.id}`} className="order-card h-100 d-flex flex-column">
        <div className="d-flex align-items-center gap-3 mb-3">
          {user.avatarUrl
            ? <img src={user.avatarUrl} alt={user.name}
                   style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover' }} />
            : <div
                className="d-flex align-items-center justify-content-center"
                style={{
                  width: 56, height: 56, borderRadius: '50%',
                  background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                  color: '#fff', fontWeight: 700, fontSize: '1.1rem',
                }}
              >{initials}</div>}
          <div className="flex-grow-1">
            <div className="fw-bold">{user.name}</div>
            {user.designation && <div className="small text-muted">{user.designation}</div>}
            {user.location && <div className="tiny text-muted">{user.location}</div>}
          </div>
        </div>

        <div className="d-flex align-items-center gap-2 mb-2 small">
          {role === 'seeker' ? (
            <>
              <i className="bi bi-receipt"></i>
              <span className="fw-semibold">{user.soughtDone}</span>
              <span className="text-muted">order{user.soughtDone === 1 ? '' : 's'} posted</span>
            </>
          ) : (
            <>
              <Stars value={user.avgRating} />
              <span className="fw-semibold">{user.avgRating ? user.avgRating.toFixed(2) : '—'}</span>
              <span className="tiny text-muted">({user.reviewCount})</span>
              {user.helpedDone > 0 && (
                <span className="tiny text-muted ms-2"><i className="bi bi-check2-circle"></i> {user.helpedDone} helped</span>
              )}
            </>
          )}
        </div>

        {user.bio && (
          <p className="text-muted small mb-3" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {user.bio}
          </p>
        )}

        {role !== 'seeker' && user.skills?.length > 0 && (
          <div className="mt-auto d-flex flex-wrap gap-1">
            {user.skills.slice(0, 4).map((s) => (
              <span key={s} className="badge bg-light text-dark border">{s}</span>
            ))}
            {user.skills.length > 4 && <span className="tiny text-muted align-self-center">+{user.skills.length - 4}</span>}
          </div>
        )}
      </Link>
    </div>
  );
}
