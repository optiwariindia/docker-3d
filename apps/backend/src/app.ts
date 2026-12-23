import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { apiV1Router } from './routes/apiV1.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const INDEX_HTML_PATH = path.join(PUBLIC_DIR, 'index.html');

export function createApp(): express.Express {
  const app = express();
  const hasFrontendBundle = fs.existsSync(INDEX_HTML_PATH);

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(
      pinoHttp({
        logger,
        autoLogging: {
          ignore: (req) => req.url === '/api/v1/health',
        },
      }),
    );
  }

  // Serve merged frontend static assets before API rate limiting / CSRF checks
  if (fs.existsSync(PUBLIC_DIR)) {
    app.use(
      express.static(PUBLIC_DIR, {
        index: hasFrontendBundle ? 'index.html' : false,
        maxAge: env.NODE_ENV === 'production' ? '1h' : 0,
      }),
    );
  }

  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());
  app.use(apiRateLimiter);
  app.use(csrfProtection);

  app.use('/api/v1', apiV1Router);

  // SPA fallback to public/index.html for non-API GET/HEAD routes
  if (hasFrontendBundle) {
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path === '/api' || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(INDEX_HTML_PATH);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
