import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().trim().min(2).max(64),
  password: z.string().min(6).max(128),
});

export const containerIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(128)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Invalid container identifier'),
});

export const stackNameParamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Invalid stack name'),
});

export const networkIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(128)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Invalid network identifier'),
});

export const volumeNameParamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Invalid volume name'),
});

export const containerLogsQuerySchema = z.object({
  tail: z.coerce.number().int().min(10).max(2000).default(200),
  since: z.coerce.number().int().nonnegative().optional(),
  search: z.string().max(200).optional(),
  stream: z.enum(['all', 'stdout', 'stderr']).default('all'),
});

export const containerStatsQuerySchema = z.object({
  hours: z.coerce.number().min(0.25).max(168).default(1),
});

export const containerActionBodySchema = z.object({
  confirm: z.boolean().optional(),
  timeoutSeconds: z.coerce.number().int().min(1).max(120).optional(),
});

export const listContainersQuerySchema = z.object({
  search: z.string().max(128).optional(),
  state: z.enum(['all', 'running', 'stopped', 'paused', 'unhealthy']).default('all'),
  stack: z.string().max(128).optional(),
});

export const eventsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
  type: z.enum(['all', 'container', 'network', 'volume', 'image', 'daemon']).default('all'),
});

export const updateSettingsSchema = z.object({
  monitoring: z.object({
    statsIntervalMs: z.number().int().min(1000).max(60000),
    containersIntervalMs: z.number().int().min(2000).max(120000),
    topologyIntervalMs: z.number().int().min(5000).max(300000),
    metricsRetentionDays: z.number().int().min(1).max(90),
    auditRetentionDays: z.number().int().min(7).max(365),
    enable3DByDefault: z.boolean(),
    defaultLogTailLines: z.number().int().min(50).max(1000),
  }),
});

export const createHostConfigSchema = z.object({
  name: z.string().trim().min(2).max(64),
  mode: z.enum(['socket', 'proxy', 'tcp-tls', 'mock']),
  endpoint: z.string().trim().min(1).max(255),
  readOnly: z.boolean().default(true),
  isEnabled: z.boolean().default(true),
  description: z.string().max(255).default(''),
});

export const auditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const userIdParamSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, 'Invalid user identifier'),
});

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may only contain letters, numbers, dots, underscores, and hyphens'),
  email: z.string().trim().email().max(128),
  password: z.string().min(8).max(128),
  role: z.enum(['admin', 'operator', 'viewer']),
  isActive: z.boolean().default(true),
});

export const updateUserSchema = z.object({
  email: z.string().trim().email().max(128).optional(),
  role: z.enum(['admin', 'operator', 'viewer']).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6).max(128),
  newPassword: z.string().min(8).max(128),
});
