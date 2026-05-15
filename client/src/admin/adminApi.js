/**
 * Admin-side API wrapper. Mirrors `client/src/api/client.js` but uses a
 * separate localStorage key (`helpo.admin.token`) so the admin session is
 * fully independent of any user session that may be open in the same browser.
 */
const ADMIN_TOKEN_KEY = 'helpo.admin.token';

export function getAdminToken() {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token) {
  if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
  else localStorage.removeItem(ADMIN_TOKEN_KEY);
}

export async function adminApi(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (auth) {
    const token = getAdminToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let finalBody;
  if (body instanceof FormData) {
    finalBody = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    finalBody = JSON.stringify(body);
  }

  const res = await fetch(`/api/admin${path}`, { method, headers, body: finalBody });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.data = data;
    throw err;
  }
  return data;
}
