import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';

export default function OrderNew() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [maxCommission, setMaxCommission] = useState('');
  const [categories, setCategories] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Public endpoint — admin-managed list of categories.
    fetch('/api/categories')
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []))
      .catch(() => setCategories([]));
  }, []);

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
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-container">
      <h1 className="section-title fontInter">Post a request for help</h1>
      <p className="section-sub">Describe the task and the maximum you'd pay. Helpers will bid below or at that amount.</p>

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
            <label htmlFor="maxCommission" className="form-label fw-semibold">Maximum commission you'll pay ($)</label>
            <input
              id="maxCommission"
              type="number"
              min="0"
              step="0.01"
              className="form-control"
              value={maxCommission}
              onChange={(e) => setMaxCommission(e.target.value)}
              required
              placeholder="50.00"
            />
          </div>

          {error && <div className="alert alert-danger py-2">{error}</div>}

          <div className="d-flex gap-2">
            <button type="submit" disabled={submitting} className="btn blackBtn">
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
