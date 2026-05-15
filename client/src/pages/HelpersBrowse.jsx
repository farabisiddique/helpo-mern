import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { Stars } from '../components/Stars';

const SORT_OPTIONS = [
  { value: 'topRated', label: 'Top rated' },
  { value: 'newest',   label: 'Newest' },
];

const RATING_OPTIONS = [
  { value: '',  label: 'Any rating' },
  { value: '4', label: '4+ stars' },
  { value: '3', label: '3+ stars' },
];

export default function HelpersBrowse() {
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState(() => paramsToForm(params));
  const [users, setUsers] = useState(null);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    setUsers(null);
    setError(null);
    const qs = params.toString();
    api(`/users/search${qs ? `?${qs}` : ''}`, { auth: false })
      .then((data) => setUsers(data.users))
      .catch((e) => setError(e.message));
  }, [params]);

  useEffect(() => { setForm(paramsToForm(params)); }, [params]);

  // Load admin-managed categories once for the filter dropdown.
  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []))
      .catch(() => setCategories([]));
  }, []);

  function applyFilters(e) {
    e?.preventDefault?.();
    setParams(formToParams(form), { replace: false });
  }
  function clearFilters() { setParams({}); }

  return (
    <div className="page-container">
      <h1 className="section-title fontInter mb-0">Find helpers</h1>
      <p className="section-sub">Search by name, skill, or rating to find someone who can help.</p>

      <form onSubmit={applyFilters} className="bg-white border rounded-3 p-3 mb-4">
        <div className="row g-2">
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Search</label>
            <input
              type="text"
              className="form-control"
              placeholder="name, designation, bio…"
              value={form.q}
              onChange={(e) => setForm((f) => ({ ...f, q: e.target.value }))}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Category</label>
            <select
              className="form-select"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Skill</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. React"
              value={form.skill}
              onChange={(e) => setForm((f) => ({ ...f, skill: e.target.value }))}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Location</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. Austin"
              value={form.location}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
            />
          </div>
          <div className="col-md-1">
            <label className="form-label small fw-semibold">Rating</label>
            <select
              className="form-select"
              value={form.minRating}
              onChange={(e) => setForm((f) => ({ ...f, minRating: e.target.value }))}
            >
              {RATING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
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
            {users ? `${users.length} helper${users.length === 1 ? '' : 's'}` : ''}
          </span>
        </div>
      </form>

      {error && <div className="alert alert-danger">{error}</div>}
      {!users && !error && <p className="text-muted">Loading…</p>}

      {users && users.length === 0 && (
        <div className="empty-card">
          <h3>No matching helpers</h3>
          <p>Try fewer filters or a broader search.</p>
        </div>
      )}

      {users && users.length > 0 && (
        <div className="row g-3">
          {users.map((u) => <HelperCard key={u.id} user={u} />)}
        </div>
      )}
    </div>
  );
}

function HelperCard({ user }) {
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
              >{initials}</div>
          }
          <div className="flex-grow-1">
            <div className="fw-bold">{user.name}</div>
            {user.designation && <div className="small text-muted">{user.designation}</div>}
            {user.location && <div className="tiny text-muted">{user.location}</div>}
          </div>
        </div>

        <div className="d-flex align-items-center gap-2 mb-2">
          <Stars value={user.avgRating} />
          <span className="small fw-semibold">{user.avgRating ? user.avgRating.toFixed(2) : '—'}</span>
          <span className="tiny text-muted">({user.reviewCount} review{user.reviewCount === 1 ? '' : 's'})</span>
        </div>

        {user.bio && (
          <p className="text-muted small mb-3" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {user.bio}
          </p>
        )}

        {user.skills?.length > 0 && (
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

function paramsToForm(params) {
  return {
    q: params.get('q') || '',
    category: params.get('category') || '',
    skill: params.get('skill') || '',
    location: params.get('location') || '',
    minRating: params.get('minRating') || '',
    sort: params.get('sort') || 'topRated',
  };
}

function formToParams(form) {
  const out = {};
  for (const [k, v] of Object.entries(form)) {
    if (v && !(k === 'sort' && v === 'topRated')) out[k] = v;
  }
  return out;
}
