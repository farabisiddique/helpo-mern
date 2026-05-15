import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { adoptSession } = useAuth();
  const token = params.get('token');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!token) {
    return (
      <div className="page-container" style={{ maxWidth: 520 }}>
        <div className="bg-white border rounded-3 p-4 text-center">
          <div style={{ fontSize: 48 }}>⚠️</div>
          <h3 className="mt-3">No reset token</h3>
          <p className="text-muted">This page expects a reset link from your email.</p>
          <Link to="/forgot-password" className="btn btn-outline-dark">Request a new link</Link>
        </div>
      </div>
    );
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const data = await api('/auth/reset-password', {
        method: 'POST',
        body: { token, password },
        auth: false,
      });
      adoptSession(data.token, data.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-container" style={{ maxWidth: 520 }}>
      <div className="bg-white border rounded-3 p-4">
        <h2>Choose a new password</h2>
        <p className="text-muted">Pick something at least 8 characters long.</p>

        <form onSubmit={onSubmit} className="mt-3">
          <div className="mb-3">
            <label className="form-label fw-semibold">New password</label>
            <input
              type="password"
              className="form-control"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoFocus
              autoComplete="new-password"
            />
          </div>
          <div className="mb-3">
            <label className="form-label fw-semibold">Confirm new password</label>
            <input
              type="password"
              className="form-control"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
            />
          </div>

          {error && <div className="alert alert-danger py-2">{error}</div>}

          <button type="submit" disabled={submitting} className="btn blackBtn w-100">
            {submitting ? 'Updating…' : 'Set new password'}
          </button>
        </form>
      </div>
    </div>
  );
}
