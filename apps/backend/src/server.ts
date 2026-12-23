import http from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createSocketServer } from './realtime/socketServer.js';
import { bootstrapDatabaseDefaults } from './services/auth/AuthService.js';
import { realtimeMonitorService } from './services/monitoring/RealtimeMonitorService.js';

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();
    await bootstrapDatabaseDefaults();
  } catch (err) {
    if (env.NODE_ENV === 'production') {
      logger.fatal({ err }, 'Cannot start in production without MongoDB connection');
      process.exit(1);
    }
    logger.warn(
      { err },
      'MongoDB not reachable in development mode; persistence and DB-backed auth disabled until connected',
    );
  }

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = createSocketServer(httpServer);

  await realtimeMonitorService.start();

  httpServer.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV, dockerAdapter: env.DOCKER_ADAPTER },
      'Docker Universe backend listening',
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    await realtimeMonitorService.stop();
    io.close();
    httpServer.close(async () => {
      await disconnectDatabase();
      logger.info('HTTP server closed cleanly');
      process.exit(0);
    });

    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
