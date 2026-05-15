import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { adoptSession } = useAuth();
  const [state, setState] = useState({ status: 'verifying', message: null });
  const ran = useRef(false);

  useEffect(() => {
    // StrictMode in dev fires effects twice. Without the guard, the second
    // call hits an already-consumed token and shows a misleading error.
    if (ran.current) return;
    ran.current = true;

    const token = params.get('token');
    if (!token) {
      setState({ status: 'error', message: 'No verification token in the URL.' });
      return;
    }

    api('/auth/verify-email', { method: 'POST', body: { token }, auth: false })
      .then((data) => {
        adoptSession(data.token, data.user);
        setState({ status: 'success', message: null });
        setTimeout(() => navigate('/', { replace: true }), 1500);
      })
      .catch((err) => setState({ status: 'error', message: err.message }));
  }, [params, navigate, adoptSession]);

  return (
    <div className="page-container" style={{ maxWidth: 520 }}>
      <div className="bg-white border rounded-3 p-4 text-center">
        {state.status === 'verifying' && (
          <>
            <div className="spinner-border text-dark mb-3" role="status" />
            <h3>Verifying your email…</h3>
          </>
        )}
        {state.status === 'success' && (
          <>
            <div style={{ fontSize: 48 }}>✅</div>
            <h3 className="mt-3">Email verified!</h3>
            <p className="text-muted">Signing you in…</p>
          </>
        )}
        {state.status === 'error' && (
          <>
            <div style={{ fontSize: 48 }}>⚠️</div>
            <h3 className="mt-3">Verification failed</h3>
            <p className="text-muted">{state.message}</p>
            <Link to="/login" className="btn btn-outline-dark mt-2">Back to login</Link>
          </>
        )}
      </div>
    </div>
  );
}
