import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../../admin/adminApi';

const EMPTY = { slug: '', name: '', description: '', sortOrder: 0, active: true };

export default function AdminSkills() {
  const [skills, setSkills] = useState(null);
  const [error, setError] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await adminApi('/skills');
      setSkills(data.skills);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function startCreate() { setEditingId('new'); setForm(EMPTY); }
  function startEdit(s) {
    setEditingId(s._id);
    setForm({
      slug: s.slug,
      name: s.name,
      description: s.description || '',
      sortOrder: s.sortOrder || 0,
      active: s.active !== false,
    });
  }
  function cancel() { setEditingId(null); setForm(EMPTY); }

  async function save(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (editingId === 'new') {
        await adminApi('/skills', { method: 'POST', body: form });
      } else {
        const { slug: _omit, ...patch } = form;
        await adminApi(`/skills/${editingId}`, { method: 'PATCH', body: patch });
      }
      cancel();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(s) {
    if (!confirm(`Delete skill "${s.name}"? It will also be removed from any profiles that list it.`)) return;
    try {
      await adminApi(`/skills/${s._id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  async function toggleActive(s) {
    try {
      await adminApi(`/skills/${s._id}`, { method: 'PATCH', body: { active: !s.active } });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  async function approve(s) {
    try {
      await adminApi(`/skills/${s._id}/approve`, { method: 'POST' });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  async function reject(s) {
    if (!confirm(`Reject and delete the proposed skill "${s.name}"? The slug will also be removed from any profiles that listed it.`)) return;
    try {
      await adminApi(`/skills/${s._id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  const pending = (skills || []).filter((s) => s.pending);
  const approved = (skills || []).filter((s) => !s.pending);

  return (
    <div>
      <header className="admin-page-header d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h1 className="admin-page-title">Skills</h1>
          <p className="admin-page-sub">Manage the skill tags helpers and seekers can pick on their profile.</p>
        </div>
        {editingId === null && (
          <button className="btn blackBtn" onClick={startCreate}>
            <i className="bi bi-plus-lg"></i> New skill
          </button>
        )}
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      {editingId !== null && (
        <div className="admin-card mb-4">
          <h5 className="admin-card-title">{editingId === 'new' ? 'New skill' : 'Edit skill'}</h5>
          <form onSubmit={save}>
            <div className="row g-3">
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Slug *</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  disabled={editingId !== 'new'}
                  placeholder="e.g. react"
                  required
                />
                {editingId !== 'new' && <div className="tiny text-muted mt-1">Slug is immutable — profiles reference it.</div>}
              </div>
              <div className="col-md-5">
                <label className="form-label small fw-semibold">Name *</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Sort order</label>
                <input
                  type="number"
                  className="form-control"
                  value={form.sortOrder}
                  onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                />
              </div>
              <div className="col-12">
                <label className="form-label small fw-semibold">Description</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  maxLength={500}
                />
              </div>
              <div className="col-12">
                <div className="form-check">
                  <input
                    type="checkbox"
                    id="skill-active"
                    className="form-check-input"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  />
                  <label htmlFor="skill-active" className="form-check-label">Active (selectable on profiles)</label>
                </div>
              </div>
            </div>
            <div className="d-flex gap-2 mt-3">
              <button type="submit" disabled={busy} className="btn blackBtn">
                {busy ? 'Saving…' : 'Save'}
              </button>
              <button type="button" className="btn btn-outline-secondary" onClick={cancel} disabled={busy}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {!skills ? (
        <p className="text-muted">Loading…</p>
      ) : (
        <>
          {pending.length > 0 && (
            <div className="admin-card mb-4" style={{ borderColor: '#ffc107' }}>
              <h5 className="admin-card-title">
                <i className="bi bi-clock-history text-warning me-2"></i>
                Pending approval ({pending.length})
              </h5>
              <p className="small text-muted">
                Proposed by users via the "Other" option on their profile. Approve to make them visible to everyone, or reject to delete and pull from any profiles that selected them.
              </p>
              <div className="d-flex flex-column gap-2">
                {pending.map((s) => (
                  <div key={s._id} className="d-flex justify-content-between align-items-center gap-3 p-2 rounded" style={{ background: '#fff8e1' }}>
                    <div>
                      <div className="fw-semibold">{s.name} <code className="tiny text-muted">{s.slug}</code></div>
                      {s.proposedBy && (
                        <div className="tiny text-muted">
                          Proposed by {s.proposedBy.name} ({s.proposedBy.email})
                        </div>
                      )}
                    </div>
                    <div className="d-flex gap-2">
                      <button className="btn btn-success btn-sm" onClick={() => approve(s)}>
                        <i className="bi bi-check-lg"></i> Approve
                      </button>
                      <button className="btn btn-outline-danger btn-sm" onClick={() => reject(s)}>
                        <i className="bi bi-x-lg"></i> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {approved.length === 0 ? (
            <div className="admin-card text-center">
              <p className="mb-0 text-muted">No approved skills yet.</p>
            </div>
          ) : (
            <div className="admin-card p-0 overflow-hidden">
              <table className="table admin-table mb-0">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Slug</th>
                    <th className="text-end">Sort</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {approved.map((s) => (
                    <tr key={s._id}>
                      <td>
                        <div className="fw-semibold">{s.name}</div>
                        {s.description && <div className="tiny text-muted">{s.description}</div>}
                      </td>
                      <td><code>{s.slug}</code></td>
                      <td className="text-end">{s.sortOrder}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() => toggleActive(s)}
                          className={`badge ${s.active ? 'bg-success' : 'bg-secondary'}`}
                          style={{ border: 0, cursor: 'pointer' }}
                          title="Click to toggle"
                        >
                          {s.active ? 'Active' : 'Hidden'}
                        </button>
                      </td>
                      <td className="text-end">
                        <button className="btn btn-sm btn-outline-secondary me-2" onClick={() => startEdit(s)}>Edit</button>
                        <button className="btn btn-sm btn-outline-danger" onClick={() => remove(s)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
