/**
 * Lazy Socket.IO singleton.
 *
 * - We don't open the connection until the user is logged in (no token = no
 *   socket). React components access it via `useChatSocket()`.
 * - On logout, call `disconnectSocket()` to clean up.
 * - Vite's dev server proxies /socket.io/* through to the API server (with
 *   `ws: true` in vite.config.js), so we always connect to the same origin
 *   regardless of dev/prod.
 */
import { io } from 'socket.io-client';
import { getToken } from '../api/client';

let socket = null;

export function getSocket() {
  const token = getToken();
  if (!token) return null;

  if (socket && socket.connected) return socket;
  if (socket) {
    socket.auth = { token };
    socket.connect();
    return socket;
  }

  socket = io({
    auth: { token },
    autoConnect: true,
    transports: ['websocket', 'polling'],
  });

  if (import.meta.env.DEV) {
    socket.on('connect', () => console.log('[socket] connected', socket.id));
    socket.on('disconnect', (reason) => console.log('[socket] disconnected', reason));
    socket.on('connect_error', (err) => console.warn('[socket] connect_error', err.message));
  }

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
