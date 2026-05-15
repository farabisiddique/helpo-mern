import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../admin/adminApi';

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase() || '').join('') || '?';
}

export default function AdminUsers() {
  const [users, setUsers] = useState(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState(null);

  function load(search) {
    setUsers(null);
    const qs = search ? `?q=${encodeURIComponent(search)}` : '';
    adminApi(`/users${qs}`).then((d) => setUsers(d.users)).catch((e) => setError(e.message));
  }

  useEffect(() => { load(''); }, []);

  return (
    <div>
      <header className="admin-page-header">
        <h1 className="admin-page-title">Users</h1>
        <p className="admin-page-sub">All registered users on the platform.</p>
      </header>

      <form
        className="d-flex gap-2 mb-3"
        onSubmit={(e) => { e.preventDefault(); load(q); }}
      >
        <input
          type="search"
          className="form-control"
          placeholder="Search name or email…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ maxWidth: 360 }}
        />
        <button className="btn btn-outline-dark">Search</button>
        {q && <button type="button" className="btn btn-outline-secondary" onClick={() => { setQ(''); load(''); }}>Clear</button>}
      </form>

      {error && <div className="alert alert-danger">{error}</div>}

      {!users ? (
        <p className="text-muted">Loading…</p>
      ) : users.length === 0 ? (
        <div className="admin-card text-center"><p className="mb-0 text-muted">No users match.</p></div>
      ) : (
        <div className="admin-card p-0 overflow-hidden">
          <table className="table admin-table mb-0">
            <thead>
              <tr>
                <th></th>
                <th>User</th>
                <th>Email</th>
                <th>Location</th>
                <th>Joined</th>
                <th>Auth</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td style={{ width: 48 }}>
                    <div className="admin-avatar">
                      {u.avatarUrl ? <img src={u.avatarUrl} alt="" /> : <span>{initials(u.name)}</span>}
                    </div>
                  </td>
                  <td>
                    <div className="fw-semibold">{u.name}</div>
                    {u.designation && <div className="tiny text-muted">{u.designation}</div>}
                  </td>
                  <td>
                    {u.email}
                    {!u.emailVerified && <span className="badge bg-warning text-dark ms-2">unverified</span>}
                  </td>
                  <td>{u.location || <span className="text-muted">—</span>}</td>
                  <td className="tiny text-muted">{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td>
                    {u.hasGoogle && <span className="badge bg-light text-dark me-1"><i className="bi bi-google"></i> Google</span>}
                    {u.emailVerified && <span className="badge bg-light text-dark">email</span>}
                  </td>
                  <td className="text-end">
                    <Link to={`/users/${u.id}`} target="_blank" className="btn btn-sm btn-outline-secondary">
                      View profile <i className="bi bi-box-arrow-up-right"></i>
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
