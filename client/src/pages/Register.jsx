import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import GoogleSignInButton from '../components/GoogleSignInButton';

export default function Register() {
  const { register } = useAuth();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const fullName = `${firstName} ${lastName}`.trim();
      const data = await register(email, password, fullName);
      setRegisteredEmail(data.email || email);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (registeredEmail) {
    return <CheckEmailNotice email={registeredEmail} />;
  }

  return (
    <div className="page-container">
      <div className="row signUpModalRow shadow-sm rounded bg-white overflow-hidden mx-0">
        <div className="col-md-5 p-4">
          <h2 className="mt-2">Create a new account</h2>
          <p className="text-muted">
            Already have an account? <Link to="/login" className="text-decoration-none">Log In</Link>
          </p>

          <form className="row mt-4" onSubmit={onSubmit}>
            <div className="col-md-6 mb-3">
              <input
                type="text"
                className="form-control signUpModalInput"
                placeholder="First Name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="col-md-6 mb-3">
              <input
                type="text"
                className="form-control signUpModalInput"
                placeholder="Last Name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
            </div>
            <div className="col-12 mb-3">
              <input
                type="email"
                className="form-control signUpModalInput"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <div className="col-12 mb-3">
              <input
                type="password"
                className="form-control signUpModalInput"
                placeholder="Password (min 8 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </div>

            {error && <div className="col-12"><div className="alert alert-danger py-2">{error}</div></div>}

            <div className="col-12">
              <button type="submit" disabled={submitting} className="btn btn-primary w-100 signUpSubmtBtn">
                {submitting ? 'Creating account…' : 'Sign Up'}
              </button>
            </div>
          </form>

          <div className="login-options"><span>Or Sign Up Using</span></div>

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
        </div>

        <div className="col-md-7 p-0 position-relative d-none d-md-block">
          <img src="/img/signupModalImage.png" className="loginModalImage w-100" alt="" />
          <div className="signUpModalEngTxt">
            <h2>Collaboration In</h2>
            <h2>One Platform</h2>
            <p>&#10003;&nbsp;Over 25,000 people asked for help</p>
            <p>&#10003;&nbsp;Access Millions of Talents and Business across the Globe</p>
            <p>&#10003;&nbsp;We have over 300 Categories</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function CheckEmailNotice({ email }) {
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  async function resend() {
    setError(null);
    setMessage(null);
    setResending(true);
    try {
      const res = await api('/auth/resend-verification', { method: 'POST', body: { email }, auth: false });
      setMessage(res.message || 'A fresh verification link has been sent.');
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="page-container" style={{ maxWidth: 560 }}>
      <div className="bg-white border rounded-3 p-4 text-center">
        <div style={{ fontSize: 48 }}>📬</div>
        <h2 className="mt-3">Check your email</h2>
        <p className="text-muted">
          We sent a verification link to <strong>{email}</strong>. Click the link to activate
          your account, then you'll be able to log in.
        </p>
        <p className="small text-muted mt-3">
          Didn't get it? Check your spam folder, or resend:
        </p>
        <button type="button" onClick={resend} disabled={resending} className="btn btn-outline-dark">
          {resending ? 'Sending…' : 'Resend verification email'}
        </button>
        {message && <div className="alert alert-success mt-3 mb-0">{message}</div>}
        {error && <div className="alert alert-danger mt-3 mb-0">{error}</div>}
        <p className="small mt-4 mb-0">
          <Link to="/login">Back to login</Link>
        </p>
      </div>
    </div>
  );
}
