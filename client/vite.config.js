import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: env.VITE_API_URL || 'http://localhost:5000',
          changeOrigin: true,
        },
        // User-uploaded files live on the API server's local disk and are
        // served at /uploads/<filename>. Forward them so <img src="/uploads/...">
        // works seamlessly in the dev client.
        '/uploads': {
          target: env.VITE_API_URL || 'http://localhost:5000',
          changeOrigin: true,
        },
        // Socket.IO uses /socket.io/* for both the polling handshake and the
        // websocket upgrade. `ws: true` is what makes the upgrade work in
        // dev — without it the connection silently falls back to polling.
        '/socket.io': {
          target: env.VITE_API_URL || 'http://localhost:5000',
          changeOrigin: true,
          ws: true,
        },
      },
    },
  };
});
