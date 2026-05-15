import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import GoogleSignInButton from '../components/GoogleSignInButton';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState(null);
  const [resendState, setResendState] = useState({ sending: false, message: null, error: null });
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setUnverifiedEmail(null);
    setResendState({ sending: false, message: null, error: null });
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      if (err.code === 'email_not_verified') {
        setUnverifiedEmail(err.data?.email || email);
      } else {
        setError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function resendVerification() {
    setResendState({ sending: true, message: null, error: null });
    try {
      const res = await api('/auth/resend-verification', {
        method: 'POST',
        body: { email: unverifiedEmail },
        auth: false,
      });
      setResendState({ sending: false, message: res.message || 'Verification email sent.', error: null });
    } catch (err) {
      setResendState({ sending: false, message: null, error: err.message });
    }
  }

  return (
    <div className="page-container">
      <div className="row loginModalRow shadow-sm rounded bg-white overflow-hidden mx-0">
        <div className="col-md-5 p-4">
          <h2 className="mt-2">Welcome To Helpo!</h2>
          <p className="text-muted">Welcome Back! Please enter your details.</p>

          <form className="mt-4" onSubmit={onSubmit}>
            <div className="mb-3">
              <input
                type="email"
                className="form-control loginModalInput"
                placeholder="Enter Your Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                autoFocus
              />
            </div>
            <div className="mb-3">
              <input
                type="password"
                className="form-control loginModalInput"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
            <div className="mb-4 text-end">
              <Link to="/forgot-password" className="text-decoration-none text-dark">Forgot Password?</Link>
            </div>

            {error && <div className="alert alert-danger py-2">{error}</div>}

            {unverifiedEmail && (
              <div className="alert alert-warning py-2">
                <div className="fw-semibold">Email not verified</div>
                <div className="small">
                  We sent a verification link to <strong>{unverifiedEmail}</strong>. Please click
                  it before logging in.
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-dark mt-2"
                  onClick={resendVerification}
                  disabled={resendState.sending}
                >
                  {resendState.sending ? 'Sending…' : 'Resend verification email'}
                </button>
                {resendState.message && <div className="small text-success mt-2">{resendState.message}</div>}
                {resendState.error && <div className="small text-danger mt-2">{resendState.error}</div>}
              </div>
            )}

            <button type="submit" disabled={submitting} className="btn btn-primary w-100 loginSubmtBtn">
              {submitting ? 'Logging in…' : 'Log In'}
            </button>
          </form>

          <div className="login-options"><span>Or Log In Using</span></div>

          <div className="text-center">
            <GoogleSignInButton />
            <button
              className="btn btn-outline-secondary w-100 d-flex align-items-center justify-content-center"
              disabled
              title="Apple sign-in is coming soon"
              style={{ cursor: 'not-allowed', opacity: 0.55 }}
            >
              <img src="https://upload.wikimedia.org/wikipedia/commons/f/fa/Apple_logo_black.svg" alt="Apple" className="me-2" width="18" height="18" />
              Continue with Apple <span className="ms-2 small text-muted">(coming soon)</span>
            </button>
          </div>

          <p className="small text-center text-muted mt-4">
            No account? <Link to="/register">Create one</Link>
          </p>
        </div>

        <div className="col-md-7 p-0 position-relative d-none d-md-block">
          <img src="/img/loginModalImage.jpeg" className="loginModalImage w-100" alt="" />
          <div className="loginModalEngTxt">
            <h2>Seeking Help</h2>
            <h2>Just Got Easier</h2>
            <p>&#10003;&nbsp;Over 25,000 people asked for help</p>
            <p>&#10003;&nbsp;Access Millions of Talents and Business across the Globe</p>
            <p>&#10003;&nbsp;We have over 300 Categories</p>
          </div>
        </div>
      </div>
    </div>
  );
}
