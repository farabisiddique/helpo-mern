import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import CategoryMultiSelect from '../components/CategoryMultiSelect';
import SkillMultiSelect from '../components/SkillMultiSelect';
import LocationPicker from '../components/LocationPicker';
import { SUPPORTED, SYMBOLS, currencyForLocation } from '../lib/money';

export default function ProfileEdit() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    api(`/users/${user.id}`)
      .then(({ user: u }) => {
        setForm({
          name: u.name || '',
          designation: u.designation || '',
          location: u.location || '',
          lat: u.lat ?? null,
          lng: u.lng ?? null,
          currency: u.currency || 'USD',
          bio: u.bio || '',
          avatarUrl: u.avatarUrl || '',
          coverUrl: u.coverUrl || '',
          skills: u.skills || [],
          categories: u.categories || [],
          portfolio: u.portfolio || [],
          facebook: u.socials?.facebook || '',
          instagram: u.socials?.instagram || '',
          linkedin: u.socials?.linkedin || '',
          twitter: u.socials?.twitter || '',
        });
      })
      .catch((e) => setError(e.message));
  }, [user]);

  if (!user) return null;
  if (error) return <div className="page-container"><div className="alert alert-danger">{error}</div></div>;
  if (!form) return <div className="page-container"><p className="text-muted">Loading…</p></div>;

  function field(key) {
    return {
      value: form[key],
      onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
    };
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        designation: form.designation.trim(),
        location: form.location.trim(),
        lat: form.lat,
        lng: form.lng,
        currency: form.currency,
        bio: form.bio,
        avatarUrl: form.avatarUrl,
        coverUrl: form.coverUrl,
        skills: form.skills,
        categories: form.categories,
        portfolio: form.portfolio,
        socials: {
          facebook:  form.facebook.trim(),
          instagram: form.instagram.trim(),
          linkedin:  form.linkedin.trim(),
          twitter:   form.twitter.trim(),
        },
      };
      await api('/users/me', { method: 'PATCH', body: payload });
      if (refresh) await refresh();
      navigate(`/users/${user.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-container" style={{ maxWidth: 760 }}>
      <h1 className="section-title fontInter">Edit profile</h1>
      <p className="section-sub">Update what people see on your public profile.</p>

      <div className="bg-white border rounded-3 p-4">
        <form onSubmit={onSubmit}>
          <h5 className="fw-bold mb-3">Basic info</h5>
          <div className="row">
            <div className="col-md-6 mb-3">
              <label className="form-label fw-semibold">Name</label>
              <input type="text" className="form-control" required {...field('name')} />
            </div>
            <div className="col-md-6 mb-3">
              <label className="form-label fw-semibold">Designation</label>
              <input type="text" className="form-control" placeholder="e.g. Web Developer" {...field('designation')} />
            </div>
            <div className="col-md-6 mb-3">
              <label className="form-label fw-semibold">Display currency</label>
              <div className="d-flex gap-2">
                <select className="form-select" {...field('currency')}>
                  {SUPPORTED.map((c) => (
                    <option key={c} value={c}>{SYMBOLS[c]} {c}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  style={{ whiteSpace: 'nowrap' }}
                  onClick={() => setForm((f) => ({ ...f, currency: currencyForLocation(f.location) }))}
                  title="Set from your location"
                >
                  From location
                </button>
              </div>
              <div className="form-text">Amounts are charged in USD; this only changes how prices are shown to you.</div>
            </div>
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold">Location</label>
            <LocationPicker
              value={{ location: form.location, lat: form.lat, lng: form.lng }}
              onChange={({ location, lat, lng }) => setForm((f) => ({ ...f, location, lat, lng }))}
            />
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold">Bio</label>
            <textarea className="form-control" rows={4} maxLength={2000} {...field('bio')} />
          </div>

          <h5 className="fw-bold mt-4 mb-3">Photos</h5>
          <ImageUploadField
            label="Profile picture"
            currentUrl={form.avatarUrl}
            onChange={(url) => setForm((f) => ({ ...f, avatarUrl: url }))}
            shape="circle"
          />
          <ImageUploadField
            label="Cover photo"
            currentUrl={form.coverUrl}
            onChange={(url) => setForm((f) => ({ ...f, coverUrl: url }))}
            shape="banner"
          />

          <h5 className="fw-bold mt-4 mb-3">Categories</h5>
          <div className="mb-3">
            <label className="form-label fw-semibold">What kinds of work?</label>
            <CategoryMultiSelect
              value={form.categories}
              onChange={(cats) => setForm((f) => ({ ...f, categories: cats }))}
            />
          </div>

          <h5 className="fw-bold mt-4 mb-3">Portfolio</h5>
          <PortfolioField
            items={form.portfolio}
            onChange={(items) => setForm((f) => ({ ...f, portfolio: items }))}
          />

          <h5 className="fw-bold mt-4 mb-3">Skills</h5>
          <div className="mb-3">
            <label className="form-label fw-semibold">What can you do?</label>
            <SkillMultiSelect
              value={form.skills}
              onChange={(skills) => setForm((f) => ({ ...f, skills }))}
            />
          </div>

          <h5 className="fw-bold mt-4 mb-3">Socials</h5>
          <div className="row">
            <div className="col-md-6 mb-3">
              <label className="form-label fw-semibold">Facebook</label>
              <input type="url" className="form-control" placeholder="https://facebook.com/…" {...field('facebook')} />
            </div>
            <div className="col-md-6 mb-3">
              <label className="form-label fw-semibold">Instagram</label>
              <input type="url" className="form-control" placeholder="https://instagram.com/…" {...field('instagram')} />
            </div>
            <div className="col-md-6 mb-3">
              <label className="form-label fw-semibold">LinkedIn</label>
              <input type="url" className="form-control" placeholder="https://linkedin.com/in/…" {...field('linkedin')} />
            </div>
            <div className="col-md-6 mb-3">
              <label className="form-label fw-semibold">Twitter / X</label>
              <input type="url" className="form-control" placeholder="https://twitter.com/…" {...field('twitter')} />
            </div>
          </div>

          {error && <div className="alert alert-danger py-2">{error}</div>}

          <div className="d-flex gap-2 mt-3">
            <button type="submit" disabled={saving} className="btn blackBtn">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            <button type="button" onClick={() => navigate(`/users/${user.id}`)} className="btn btn-outline-secondary">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ImageUploadField({ label, currentUrl, onChange, shape = 'banner' }) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState(null);

  const previewStyle = shape === 'circle'
    ? { width: 96, height: 96, borderRadius: '50%', objectFit: 'cover', border: '1px solid #ddd' }
    : { width: '100%', maxHeight: 180, objectFit: 'cover', borderRadius: 8, border: '1px solid #ddd' };

  async function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const data = await api('/uploads', { method: 'POST', body: fd });
      onChange(data.url);
    } catch (er) {
      setErr(er.message);
    } finally {
      setUploading(false);
      e.target.value = ''; // allow re-selecting the same file
    }
  }

  return (
    <div className="mb-3">
      <label className="form-label fw-semibold">{label}</label>
      <div className="d-flex flex-column gap-2">
        {currentUrl ? (
          <img src={currentUrl} alt="" style={previewStyle} />
        ) : (
          <div
            style={{
              ...previewStyle,
              background: '#f3f3f5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#888',
              fontSize: 14,
            }}
          >
            No {label.toLowerCase()} yet
          </div>
        )}
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={onFile}
            disabled={uploading}
            className="form-control"
            style={{ maxWidth: 360 }}
          />
          {uploading && <span className="small text-muted">Uploading…</span>}
          {currentUrl && !uploading && (
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => onChange('')}>
              Remove
            </button>
          )}
        </div>
        <div className="tiny text-muted">JPEG, PNG, WebP, or GIF, up to 5 MB.</div>
        {err && <div className="alert alert-danger py-2 mb-0">{err}</div>}
      </div>
    </div>
  );
}

const PORTFOLIO_MAX = 24;

function PortfolioField({ items, onChange }) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState(null);

  async function onFiles(e) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setErr(null);

    const remaining = PORTFOLIO_MAX - items.length;
    if (remaining <= 0) {
      setErr(`Portfolio is capped at ${PORTFOLIO_MAX} images.`);
      e.target.value = '';
      return;
    }
    const toUpload = files.slice(0, remaining);
    const skipped = files.length - toUpload.length;

    setUploading(true);
    try {
      const uploaded = await Promise.all(
        toUpload.map(async (file) => {
          const fd = new FormData();
          fd.append('file', file);
          const data = await api('/uploads', { method: 'POST', body: fd });
          return data.url;
        })
      );
      onChange([...items, ...uploaded]);
      if (skipped > 0) {
        setErr(`Only added ${toUpload.length}; portfolio cap is ${PORTFOLIO_MAX}.`);
      }
    } catch (er) {
      setErr(er.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function removeAt(idx) {
    onChange(items.filter((_, i) => i !== idx));
  }

  return (
    <div className="mb-3">
      <div className="d-flex flex-column gap-2">
        {items.length > 0 ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
              gap: 8,
            }}
          >
            {items.map((url, idx) => (
              <div
                key={`${url}-${idx}`}
                style={{ position: 'relative', aspectRatio: '1 / 1', border: '1px solid #ddd', borderRadius: 8, overflow: 'hidden' }}
              >
                <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <button
                  type="button"
                  onClick={() => removeAt(idx)}
                  title="Remove"
                  style={{
                    position: 'absolute',
                    top: 4,
                    right: 4,
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    border: 'none',
                    background: 'rgba(0,0,0,0.7)',
                    color: '#fff',
                    fontSize: 14,
                    lineHeight: 1,
                    cursor: 'pointer',
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div
            style={{
              padding: '24px 16px',
              background: '#f3f3f5',
              borderRadius: 8,
              border: '1px dashed #ccc',
              color: '#888',
              fontSize: 14,
              textAlign: 'center',
            }}
          >
            No portfolio images yet
          </div>
        )}

        <div className="d-flex align-items-center gap-2 flex-wrap">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            onChange={onFiles}
            disabled={uploading || items.length >= PORTFOLIO_MAX}
            className="form-control"
            style={{ maxWidth: 360 }}
          />
          {uploading && <span className="small text-muted">Uploading…</span>}
          <span className="tiny text-muted">{items.length} / {PORTFOLIO_MAX}</span>
        </div>
        <div className="tiny text-muted">JPEG, PNG, WebP, or GIF, up to 5 MB each. Pick multiple at once.</div>
        {err && <div className="alert alert-danger py-2 mb-0">{err}</div>}
      </div>
    </div>
  );
}
