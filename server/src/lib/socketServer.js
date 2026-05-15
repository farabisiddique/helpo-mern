/**
 * Socket.IO server setup. Exports init() to attach to the HTTP server, plus
 * helpers the REST routes use to emit events at the right rooms.
 *
 * Auth model:
 *   - Handshake: client passes a JWT via `auth.token`.
 *   - We verify the JWT with the same secret the REST API uses.
 *   - On connect, the socket joins room `user:<userId>` so emits to a user
 *     reach every tab/device they have open.
 *
 * Why per-user rooms (not per-thread): a user may have many threads open or
 * none, but always wants thread-updates from anywhere in the app (e.g. the
 * navbar unread badge needs to update even when they're not viewing the
 * thread). Per-user delivery handles all of those cases with one room.
 */
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

let io = null;

function init(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_ORIGIN || '*',
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Missing auth token'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.data.userId = decoded.sub;
      next();
    } catch {
      next(new Error('Invalid auth token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
    // We deliberately don't expose any other socket events. All sending is
    // done via REST so we can use the existing auth + validation, and the
    // server just pushes deliveries through here.
  });

  return io;
}

function getIO() {
  if (!io) throw new Error('Socket.IO not initialized');
  return io;
}

function emitToUser(userId, event, payload) {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
}

module.exports = { init, getIO, emitToUser };
