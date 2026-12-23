import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:8080'),
  MONGODB_URI: z.string().default('mongodb://localhost:27017/docker_universe'),

  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default('dev-only-jwt-secret-change-in-production-32chars'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(10).default(180),

  INITIAL_ADMIN_USERNAME: z.string().default('admin'),
  INITIAL_ADMIN_EMAIL: z.string().email().default('admin@docker-universe.local'),
  INITIAL_ADMIN_PASSWORD: z.string().default('ChangeMeNow!123'),

  DOCKER_ADAPTER: z.enum(['dockerode', 'mock']).default('dockerode'),
  DOCKER_SOCKET_PATH: z.string().default('/var/run/docker.sock'),
  DOCKER_HOST: z.string().optional().default(''),
  DOCKER_TLS_VERIFY: z.string().optional().default('0'),
  DOCKER_CERT_PATH: z.string().optional().default(''),
  DOCKER_READ_ONLY: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  HOST_PROC_PATH: z.string().default('/proc'),

  POLL_STATS_INTERVAL_MS: z.coerce.number().int().min(1000).max(60000).default(3000),
  POLL_CONTAINERS_INTERVAL_MS: z.coerce.number().int().min(2000).max(120000).default(10000),
  POLL_TOPOLOGY_INTERVAL_MS: z.coerce.number().int().min(5000).max(300000).default(30000),
  METRICS_AGGREGATION_INTERVAL_MS: z.coerce.number().int().min(10000).max(600000).default(60000),
  METRICS_RETENTION_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  AUDIT_RETENTION_DAYS: z.coerce.number().int().min(7).max(365).default(90),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;

if (
  data.NODE_ENV === 'production' &&
  data.JWT_SECRET.includes('change-me')
) {
  console.error('FATAL: JWT_SECRET must be set to a strong random value in production.');
  process.exit(1);
}

export const env = {
  ...data,
  corsOrigins: data.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};
