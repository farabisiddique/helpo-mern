import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../admin/adminApi';

const STATUSES = ['', 'open', 'in_progress', 'completed', 'verified', 'cancelled'];

export default function AdminOrders() {
  const [orders, setOrders] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState(null);

  function load() {
    setOrders(null);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    const qs = params.toString();
    adminApi(`/orders${qs ? `?${qs}` : ''}`).then((d) => setOrders(d.orders)).catch((e) => setError(e.message));
  }

  useEffect(() => { load(); }, []);

  return (
    <div>
      <header className="admin-page-header">
        <h1 className="admin-page-title">Orders</h1>
        <p className="admin-page-sub">All orders on the platform.</p>
      </header>

      <form className="d-flex gap-2 mb-3 flex-wrap" onSubmit={(e) => { e.preventDefault(); load(); }}>
        <input
          type="search"
          className="form-control"
          placeholder="Search title or description…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ maxWidth: 320 }}
        />
        <select
          className="form-select"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          style={{ maxWidth: 180 }}
        >
          {STATUSES.map((s) => <option key={s} value={s}>{s ? s.replace('_', ' ') : 'All statuses'}</option>)}
        </select>
        <button className="btn btn-outline-dark">Apply</button>
      </form>

      {error && <div className="alert alert-danger">{error}</div>}

      {!orders ? (
        <p className="text-muted">Loading…</p>
      ) : orders.length === 0 ? (
        <div className="admin-card text-center"><p className="mb-0 text-muted">No orders match.</p></div>
      ) : (
        <div className="admin-card p-0 overflow-hidden">
          <table className="table admin-table mb-0">
            <thead>
              <tr>
                <th>Title</th>
                <th>Seeker</th>
                <th>Helper</th>
                <th>Category</th>
                <th className="text-end">Max / Agreed</th>
                <th>Status</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o._id}>
                  <td className="fw-semibold">{o.title}</td>
                  <td>{o.seekerId?.name || '—'}</td>
                  <td>{o.helperId?.name || <span className="text-muted">—</span>}</td>
                  <td><code>{o.category || '—'}</code></td>
                  <td className="text-end">
                    ${Number(o.maxCommission).toLocaleString()}
                    {o.agreedCommission != null && <> / <strong>${Number(o.agreedCommission).toLocaleString()}</strong></>}
                  </td>
                  <td><span className={`status-pill ${o.status}`}>{o.status.replace('_', ' ')}</span></td>
                  <td className="tiny text-muted">{new Date(o.createdAt).toLocaleDateString()}</td>
                  <td className="text-end">
                    <Link to={`/orders/${o._id}`} target="_blank" className="btn btn-sm btn-outline-secondary">
                      View <i className="bi bi-box-arrow-up-right"></i>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
