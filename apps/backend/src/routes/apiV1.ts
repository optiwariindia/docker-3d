import { Router } from 'express';
import {
  auditLogsQuerySchema,
  changePasswordSchema,
  containerActionBodySchema,
  containerIdParamSchema,
  containerLogsQuerySchema,
  containerStatsQuerySchema,
  createUserSchema,
  eventsQuerySchema,
  listContainersQuerySchema,
  loginSchema,
  networkIdParamSchema,
  stackNameParamSchema,
  updateSettingsSchema,
  updateUserSchema,
  userIdParamSchema,
  volumeNameParamSchema,
} from '@docker-universe/shared';
import {
  getSettingsController,
  listAuditLogsController,
  listHostConfigsController,
  updateSettingsController,
} from '../controllers/adminController.js';
import {
  changePasswordController,
  csrfController,
  loginController,
  logoutController,
  meController,
} from '../controllers/authController.js';
import {
  createUserController,
  deleteUserController,
  listUsersController,
  updateUserController,
} from '../controllers/userController.js';
import {
  eventsController,
  getContainerDetailController,
  getContainerLogsController,
  getContainerStatsController,
  getNetworkDetailController,
  getStackDetailController,
  getVolumeDetailController,
  healthController,
  hostMetricsController,
  listContainersController,
  listHostsController,
  listImagesController,
  listNetworksController,
  listStacksController,
  listVolumesController,
  makeContainerActionController,
  overviewController,
} from '../controllers/dockerController.js';
import { sseContainerLogsController, sseStreamController } from '../controllers/streamController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { authRateLimiter, mutationRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';

export const apiV1Router = Router();

// Public health & CSRF bootstrap
apiV1Router.get('/health', healthController);
apiV1Router.get('/auth/csrf', csrfController);

// Authentication
apiV1Router.post(
  '/auth/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  loginController,
);
apiV1Router.post('/auth/logout', requireAuth, logoutController);
apiV1Router.get('/auth/me', requireAuth, meController);
apiV1Router.post(
  '/auth/change-password',
  requireAuth,
  mutationRateLimiter,
  validateRequest({ body: changePasswordSchema }),
  changePasswordController,
);

// User Management (Admin only)
apiV1Router.get('/users', requireAuth, requireRole('admin'), listUsersController);
apiV1Router.post(
  '/users',
  requireAuth,
  requireRole('admin'),
  mutationRateLimiter,
  validateRequest({ body: createUserSchema }),
  createUserController,
);
apiV1Router.patch(
  '/users/:id',
  requireAuth,
  requireRole('admin'),
  mutationRateLimiter,
  validateRequest({ params: userIdParamSchema, body: updateUserSchema }),
  updateUserController,
);
apiV1Router.delete(
  '/users/:id',
  requireAuth,
  requireRole('admin'),
  mutationRateLimiter,
  validateRequest({ params: userIdParamSchema }),
  deleteUserController,
);

// Real-time Server-Sent Events (SSE) streams
apiV1Router.get('/stream', requireAuth, sseStreamController);
apiV1Router.get(
  '/containers/:id/logs/stream',
  requireAuth,
  validateRequest({ params: containerIdParamSchema }),
  sseContainerLogsController,
);

// Monitoring & Discovery (Read-only, requires authenticated user)
apiV1Router.get('/hosts', requireAuth, listHostsController);
apiV1Router.get('/overview', requireAuth, overviewController);
apiV1Router.get('/stacks', requireAuth, listStacksController);
apiV1Router.get(
  '/stacks/:name',
  requireAuth,
  validateRequest({ params: stackNameParamSchema }),
  getStackDetailController,
);

apiV1Router.get(
  '/containers',
  requireAuth,
  validateRequest({ query: listContainersQuerySchema }),
  listContainersController,
);
apiV1Router.get(
  '/containers/:id',
  requireAuth,
  validateRequest({ params: containerIdParamSchema }),
  getContainerDetailController,
);
apiV1Router.get(
  '/containers/:id/stats',
  requireAuth,
  validateRequest({ params: containerIdParamSchema, query: containerStatsQuerySchema }),
  getContainerStatsController,
);
apiV1Router.get(
  '/containers/:id/logs',
  requireAuth,
  validateRequest({ params: containerIdParamSchema, query: containerLogsQuerySchema }),
  getContainerLogsController,
);

// Container Lifecycle Management (Requires operator or admin role + CSRF + rate limit)
apiV1Router.post(
  '/containers/:id/start',
  requireAuth,
  requireRole('admin', 'operator'),
  mutationRateLimiter,
  validateRequest({ params: containerIdParamSchema, body: containerActionBodySchema }),
  makeContainerActionController('start'),
);
apiV1Router.post(
  '/containers/:id/stop',
  requireAuth,
  requireRole('admin', 'operator'),
  mutationRateLimiter,
  validateRequest({ params: containerIdParamSchema, body: containerActionBodySchema }),
  makeContainerActionController('stop'),
);
apiV1Router.post(
  '/containers/:id/restart',
  requireAuth,
  requireRole('admin', 'operator'),
  mutationRateLimiter,
  validateRequest({ params: containerIdParamSchema, body: containerActionBodySchema }),
  makeContainerActionController('restart'),
);
apiV1Router.post(
  '/containers/:id/pause',
  requireAuth,
  requireRole('admin', 'operator'),
  mutationRateLimiter,
  validateRequest({ params: containerIdParamSchema, body: containerActionBodySchema }),
  makeContainerActionController('pause'),
);
apiV1Router.post(
  '/containers/:id/unpause',
  requireAuth,
  requireRole('admin', 'operator'),
  mutationRateLimiter,
  validateRequest({ params: containerIdParamSchema, body: containerActionBodySchema }),
  makeContainerActionController('unpause'),
);

// Networks (Read-only in v1)
apiV1Router.get('/networks', requireAuth, listNetworksController);
apiV1Router.get(
  '/networks/:id',
  requireAuth,
  validateRequest({ params: networkIdParamSchema }),
  getNetworkDetailController,
);

// Volumes (Read-only; auto-deletion prohibited)
apiV1Router.get('/volumes', requireAuth, listVolumesController);
apiV1Router.get(
  '/volumes/:name',
  requireAuth,
  validateRequest({ params: volumeNameParamSchema }),
  getVolumeDetailController,
);

// Images, Host Metrics & Events
apiV1Router.get('/images', requireAuth, listImagesController);
apiV1Router.get('/host/metrics', requireAuth, hostMetricsController);
apiV1Router.get(
  '/events',
  requireAuth,
  validateRequest({ query: eventsQuerySchema }),
  eventsController,
);

// Settings, Host Configs & Audit Logs
apiV1Router.get('/settings', requireAuth, getSettingsController);
apiV1Router.patch(
  '/settings',
  requireAuth,
  requireRole('admin'),
  validateRequest({ body: updateSettingsSchema }),
  updateSettingsController,
);
apiV1Router.get('/host-configs', requireAuth, listHostConfigsController);
apiV1Router.get(
  '/audit-logs',
  requireAuth,
  requireRole('admin', 'operator'),
  validateRequest({ query: auditLogsQuerySchema }),
  listAuditLogsController,
);
