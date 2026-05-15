import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../../admin/adminApi';

const EMPTY = { slug: '', name: '', description: '', iconName: '', sortOrder: 0, active: true };

export default function AdminCategories() {
  const [cats, setCats] = useState(null);
  const [error, setError] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await adminApi('/categories');
      setCats(data.categories);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function startCreate() {
    setEditingId('new');
    setForm(EMPTY);
  }
  function startEdit(c) {
    setEditingId(c._id);
    setForm({
      slug: c.slug,
      name: c.name,
      description: c.description || '',
      iconName: c.iconName || '',
      sortOrder: c.sortOrder || 0,
      active: c.active !== false,
    });
  }
  function cancel() {
    setEditingId(null);
    setForm(EMPTY);
  }

  async function save(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (editingId === 'new') {
        await adminApi('/categories', { method: 'POST', body: form });
      } else {
        // slug is immutable server-side; don't send it.
        const { slug: _omit, ...patch } = form;
        await adminApi(`/categories/${editingId}`, { method: 'PATCH', body: patch });
      }
      cancel();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(c) {
    if (!confirm(`Delete category "${c.name}"? Orders that already use this slug will keep the label, but it won't appear in future order forms.`)) return;
    try {
      await adminApi(`/categories/${c._id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  async function toggleActive(c) {
    try {
      await adminApi(`/categories/${c._id}`, { method: 'PATCH', body: { active: !c.active } });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  async function approve(c) {
    try {
      await adminApi(`/categories/${c._id}/approve`, { method: 'POST' });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  async function reject(c) {
    if (!confirm(`Reject and delete the proposed category "${c.name}"? The slug will also be removed from any profiles that listed it.`)) return;
    try {
      await adminApi(`/categories/${c._id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  const pending = (cats || []).filter((c) => c.pending);
  const approved = (cats || []).filter((c) => !c.pending);

  return (
    <div>
      <header className="admin-page-header d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <h1 className="admin-page-title">Categories</h1>
          <p className="admin-page-sub">Manage the buckets Seekers pick from when posting an order.</p>
        </div>
        {editingId === null && (
          <button className="btn blackBtn" onClick={startCreate}>
            <i className="bi bi-plus-lg"></i> New category
          </button>
        )}
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      {editingId !== null && (
        <div className="admin-card mb-4">
          <h5 className="admin-card-title">{editingId === 'new' ? 'New category' : 'Edit category'}</h5>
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
                  placeholder="e.g. web-dev"
                  required
                />
                {editingId !== 'new' && <div className="tiny text-muted mt-1">Slug is immutable — historical orders reference it.</div>}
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
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Icon name <span className="text-muted">(bi-…)</span></label>
                <div className="input-group">
                  <span className="input-group-text"><i className={`bi bi-${form.iconName || 'tag'}`}></i></span>
                  <input
                    type="text"
                    className="form-control"
                    value={form.iconName}
                    onChange={(e) => setForm({ ...form, iconName: e.target.value })}
                    placeholder="e.g. tools"
                  />
                </div>
              </div>
              <div className="col-md-8">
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
                    id="active"
                    className="form-check-input"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  />
                  <label htmlFor="active" className="form-check-label">Active (visible to Seekers in the order form)</label>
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

      {!cats ? (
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
                These were proposed by users via the "Other" option on their profile. Approve to make them visible to everyone, or reject to delete the suggestion and pull it from any profiles that selected it.
              </p>
              <div className="d-flex flex-column gap-2">
                {pending.map((c) => (
                  <div key={c._id} className="d-flex justify-content-between align-items-center gap-3 p-2 rounded" style={{ background: '#fff8e1' }}>
                    <div>
                      <div className="fw-semibold">{c.name} <code className="tiny text-muted">{c.slug}</code></div>
                      {c.proposedBy && (
                        <div className="tiny text-muted">
                          Proposed by {c.proposedBy.name} ({c.proposedBy.email})
                        </div>
                      )}
                    </div>
                    <div className="d-flex gap-2">
                      <button className="btn btn-success btn-sm" onClick={() => approve(c)}>
                        <i className="bi bi-check-lg"></i> Approve
                      </button>
                      <button className="btn btn-outline-danger btn-sm" onClick={() => reject(c)}>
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
              <p className="mb-0 text-muted">No approved categories yet.</p>
            </div>
          ) : (
            <div className="admin-card p-0 overflow-hidden">
              <table className="table admin-table mb-0">
                <thead>
                  <tr>
                    <th></th>
                    <th>Name</th>
                    <th>Slug</th>
                    <th className="text-end">Sort</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {approved.map((c) => (
                    <tr key={c._id}>
                      <td style={{ width: 40 }}><i className={`bi bi-${c.iconName || 'tag'}`}></i></td>
                      <td>
                        <div className="fw-semibold">{c.name}</div>
                        {c.description && <div className="tiny text-muted">{c.description}</div>}
                      </td>
                      <td><code>{c.slug}</code></td>
                      <td className="text-end">{c.sortOrder}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() => toggleActive(c)}
                          className={`badge ${c.active ? 'bg-success' : 'bg-secondary'}`}
                          style={{ border: 0, cursor: 'pointer' }}
                          title="Click to toggle"
                        >
                          {c.active ? 'Active' : 'Hidden'}
                        </button>
                      </td>
                      <td className="text-end">
                        <button className="btn btn-sm btn-outline-secondary me-2" onClick={() => startEdit(c)}>Edit</button>
                        <button className="btn btn-sm btn-outline-danger" onClick={() => remove(c)}>Delete</button>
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
