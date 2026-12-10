// Real-time updates with Socket.IO.
//
// The chat and the notification drawer need live messages and task
// changes. Every socket joins a room per project, and the server pushes
// an event after each write.
import { Server } from 'socket.io';
import { userForSession, readToken } from './auth.js';
import { config } from './config.js';

let io = null;

export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    path: '/ws',
    cors: { origin: true, credentials: true }
  });

  io.use(async (socket, next) => {
    try {
      // The handshake carries the same session cookie as the API.
      const token = readToken(socket.request);
      const user = token ? await userForSession(token) : null;
      if (!user) return next(new Error('not_authenticated'));
      socket.data.user = user;
      next();
    } catch (err) {
      next(new Error('not_authenticated'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join('user:' + user.id);

    socket.on('project:join', (projectId) => {
      if (projectId) socket.join('project:' + projectId);
    });

    socket.on('project:leave', (projectId) => {
      if (projectId) socket.leave('project:' + projectId);
    });
  });

  return io;
}

export function getIo() { return io; }

// Push an event to one user, whatever page they are on.
export function toUser(userId, event, payload) {
  if (io) io.to('user:' + userId).emit(event, payload);
}

// Push an event to everyone who has the project open.
export function toProject(projectId, event, payload) {
  if (io) io.to('project:' + projectId).emit(event, payload);
}

export { config };
