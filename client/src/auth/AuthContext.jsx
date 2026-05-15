import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../api/client';
import { getSocket, disconnectSocket } from '../lib/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  // Open the realtime socket on login, close it on logout. Keeping this in
  // one place (the auth context) means no other component has to remember.
  useEffect(() => {
    if (user) getSocket();
    else disconnectSocket();
  }, [user]);

  const login = useCallback(async (email, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email, password }, auth: false });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (email, password, name) => {
    // Register no longer returns a token — the user must verify their email
    // before logging in. We pass the response back so the caller can show the
    // "check your email" success state.
    return api('/auth/register', { method: 'POST', body: { email, password, name }, auth: false });
  }, []);

  // Used by VerifyEmail and ResetPassword pages: they receive a fresh JWT
  // from those endpoints and want to drop straight into a logged-in session.
  const adoptSession = useCallback((token, userObj) => {
    setToken(token);
    setUser(userObj);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await api('/auth/me');
      setUser(data.user);
    } catch {
      setToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh, adoptSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
