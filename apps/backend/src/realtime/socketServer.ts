import type { Server as HttpServer } from 'node:http';
import type { ClientToServerEvents, ServerToClientEvents } from '@docker-universe/shared';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ACCESS_TOKEN_COOKIE } from '../middleware/auth.js';
import { verifyAccessToken } from '../services/auth/AuthService.js';
import { dockerAdapter } from '../services/docker/index.js';
import { realtimeMonitorService } from '../services/monitoring/RealtimeMonitorService.js';

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = decodeURIComponent(part.slice(eqIndex + 1).trim());
    result[key] = val;
  }
  return result;
}

export function createSocketServer(
  httpServer: HttpServer,
): SocketIOServer<ClientToServerEvents, ServerToClientEvents> {
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: env.corsOrigins,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use((socket, next) => {
    const cookies = parseCookieHeader(socket.handshake.headers.cookie);
    const token = cookies[ACCESS_TOKEN_COOKIE];
    if (!token) {
      next(new Error('Unauthorized: missing session cookie'));
      return;
    }

    try {
      const user = verifyAccessToken(token);
      socket.data.user = user;
      next();
    } catch {
      next(new Error('Unauthorized: invalid session token'));
    }
  });

  io.on('connection', (socket) => {
    logger.debug({ socketId: socket.id, user: socket.data.user?.username }, 'Socket connected');

    void socket.join(`host:${dockerAdapter.hostId}`);

    void dockerAdapter.ping().then((dockerConnected) => {
      socket.emit('connection:status', {
        connected: true,
        dockerConnected,
        adapter: dockerAdapter.mode,
        readOnly: dockerAdapter.readOnly,
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('subscribe:host', (hostId) => {
      if (typeof hostId === 'string' && hostId.length > 0 && hostId.length < 64) {
        void socket.join(`host:${hostId}`);
      }
    });

    socket.on('subscribe:container', (containerId) => {
      if (/^[a-zA-Z0-9_.-]+$/.test(containerId)) {
        void socket.join(`container:${containerId}`);
      }
    });

    socket.on('unsubscribe:container', (containerId) => {
      void socket.leave(`container:${containerId}`);
    });

    socket.on('subscribe:logs', ({ containerId, tail }) => {
      if (!/^[a-zA-Z0-9_.-]+$/.test(containerId)) return;
      void socket.join(`logs:${containerId}`);
      void realtimeMonitorService.subscribeSocketLogs(
        socket.id,
        containerId,
        Math.min(Math.max(tail ?? 100, 10), 500),
      );
    });

    socket.on('unsubscribe:logs', (containerId) => {
      void socket.leave(`logs:${containerId}`);
      realtimeMonitorService.unsubscribeSocketLogs(socket.id, containerId);
    });

    socket.on('disconnect', () => {
      realtimeMonitorService.unsubscribeSocketLogs(socket.id);
      logger.debug({ socketId: socket.id }, 'Socket disconnected');
    });
  });

  realtimeMonitorService.attachSocketServer(io);
  return io;
}
