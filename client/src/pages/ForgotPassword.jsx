import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api('/auth/forgot-password', {
        method: 'POST',
        body: { email },
        auth: false,
      });
      setMessage(res.message || 'If that email is registered, reset instructions are on their way.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-container" style={{ maxWidth: 520 }}>
      <div className="bg-white border rounded-3 p-4">
        <h2>Reset your password</h2>
        <p className="text-muted">
          Enter the email tied to your HELPO account. We'll send you a link to choose a new password.
        </p>

        <form onSubmit={onSubmit} className="mt-3">
          <div className="mb-3">
            <input
              type="email"
              className="form-control"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
              autoComplete="email"
            />
          </div>

          {message && <div className="alert alert-success py-2">{message}</div>}
          {error && <div className="alert alert-danger py-2">{error}</div>}

          <button type="submit" disabled={submitting} className="btn blackBtn w-100">
            {submitting ? 'Sending…' : 'Send reset link'}
          </button>
        </form>

        <p className="small text-center text-muted mt-3 mb-0">
          Remembered it? <Link to="/login">Back to login</Link>
        </p>
      </div>
    </div>
  );
}
