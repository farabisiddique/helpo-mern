import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';

/**
 * Renders Google's official "Sign in with Google" button. On success, hands
 * the ID token to our /auth/google endpoint and adopts the returned session.
 *
 * If VITE_GOOGLE_CLIENT_ID is missing, renders a disabled placeholder so the
 * dev environment still loads.
 */
export default function GoogleSignInButton() {
  const { adoptSession } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    return (
      <button className="btn btn-outline-secondary w-100 d-flex align-items-center justify-content-center mb-3" disabled title="Set VITE_GOOGLE_CLIENT_ID in client/.env">
        <img src="https://upload.wikimedia.org/wikipedia/commons/5/53/Google_%22G%22_Logo.svg" alt="Google" className="me-2" width="20" height="20" />
        Continue with Google
      </button>
    );
  }

  async function onSuccess(credentialResponse) {
    setError(null);
    setBusy(true);
    try {
      const data = await api('/auth/google', {
        method: 'POST',
        body: { credential: credentialResponse.credential },
        auth: false,
      });
      adoptSession(data.token, data.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function onError() {
    setError('Google sign-in was cancelled or failed. Please try again.');
  }

  return (
    <div className="mb-3">
      <div style={{ opacity: busy ? 0.6 : 1, pointerEvents: busy ? 'none' : 'auto' }}>
        <GoogleLogin
          onSuccess={onSuccess}
          onError={onError}
          width="100%"
          theme="outline"
          size="large"
          text="continue_with"
          shape="rectangular"
        />
      </div>
      {error && <div className="alert alert-danger py-2 mt-2 mb-0 small">{error}</div>}
    </div>
  );
}
