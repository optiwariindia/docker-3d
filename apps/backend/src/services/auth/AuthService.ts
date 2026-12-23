import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { UserProfile, UserRole } from '@docker-universe/shared';
import { isDatabaseConnected } from '../../config/database.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppSettingsModel } from '../../models/AppSettings.js';
import { DockerHostModel } from '../../models/DockerHost.js';
import { type UserDocument, UserModel } from '../../models/User.js';
import { UnauthorizedError } from '../../utils/errors.js';

export function toUserProfile(userDoc: UserDocument): UserProfile {
  return {
    id: String(userDoc._id),
    username: userDoc.username,
    email: userDoc.email,
    role: userDoc.role,
    isActive: userDoc.isActive,
    lastLoginAt: userDoc.lastLoginAt ? userDoc.lastLoginAt.toISOString() : null,
    createdAt: userDoc.createdAt.toISOString(),
  };
}

export interface JwtTokenPayload {
  sub: string;
  username: string;
  role: UserRole;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, originalHex] = storedHash.split(':');
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function signAccessToken(payload: JwtTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    issuer: 'docker-universe',
    audience: 'docker-universe-client',
  });
}

export function verifyAccessToken(token: string): JwtTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, {
      issuer: 'docker-universe',
      audience: 'docker-universe-client',
    }) as jwt.JwtPayload;

    if (!decoded.sub || !decoded.username || !decoded.role) {
      throw new UnauthorizedError('Invalid token claims');
    }

    return {
      sub: String(decoded.sub),
      username: String(decoded.username),
      role: decoded.role as UserRole,
    };
  } catch {
    throw new UnauthorizedError('Invalid or expired authentication token');
  }
}

export async function bootstrapDatabaseDefaults(): Promise<void> {
  if (!isDatabaseConnected()) return;

  const userCount = await UserModel.countDocuments();
  if (userCount === 0 && env.INITIAL_ADMIN_PASSWORD) {
    await UserModel.create({
      username: env.INITIAL_ADMIN_USERNAME,
      email: env.INITIAL_ADMIN_EMAIL,
      passwordHash: hashPassword(env.INITIAL_ADMIN_PASSWORD),
      role: 'admin',
      isActive: true,
    });
    logger.warn(
      { username: env.INITIAL_ADMIN_USERNAME },
      'Created initial bootstrap admin account. Rotate INITIAL_ADMIN_PASSWORD promptly.',
    );
  }

  const settingsExists = await AppSettingsModel.findOne({ key: 'global' });
  if (!settingsExists) {
    await AppSettingsModel.create({
      key: 'global',
      monitoring: {
        statsIntervalMs: env.POLL_STATS_INTERVAL_MS,
        containersIntervalMs: env.POLL_CONTAINERS_INTERVAL_MS,
        topologyIntervalMs: env.POLL_TOPOLOGY_INTERVAL_MS,
        metricsRetentionDays: env.METRICS_RETENTION_DAYS,
        auditRetentionDays: env.AUDIT_RETENTION_DAYS,
        enable3DByDefault: true,
        defaultLogTailLines: 200,
      },
      updatedBy: 'system',
    });
  }

  const defaultHostExists = await DockerHostModel.findOne({ hostId: 'local-docker' });
  if (!defaultHostExists) {
    const mode =
      env.DOCKER_ADAPTER === 'mock'
        ? 'mock'
        : env.DOCKER_HOST
          ? env.DOCKER_TLS_VERIFY === '1'
            ? 'tcp-tls'
            : 'proxy'
          : 'socket';
    const endpoint =
      env.DOCKER_ADAPTER === 'mock'
        ? 'mock://docker-engine'
        : env.DOCKER_HOST || env.DOCKER_SOCKET_PATH;

    await DockerHostModel.create({
      hostId: 'local-docker',
      name: 'Local Docker Engine',
      mode,
      endpoint,
      isDefault: true,
      isEnabled: true,
      readOnly: env.DOCKER_READ_ONLY,
      description: 'Primary configured Docker Engine connection',
    });
  }
}

export async function authenticateUser(
  username: string,
  password: string,
): Promise<{ user: UserProfile; token: string }> {
  if (!isDatabaseConnected()) {
    throw new UnauthorizedError('Authentication database is unavailable');
  }

  const userDoc = await UserModel.findOne({ username, isActive: true });
  if (!userDoc || !verifyPassword(password, userDoc.passwordHash)) {
    throw new UnauthorizedError('Invalid username or password');
  }

  userDoc.lastLoginAt = new Date();
  await userDoc.save();

  const user: UserProfile = toUserProfile(userDoc);

  const token = signAccessToken({
    sub: user.id,
    username: user.username,
    role: user.role,
  });

  return { user, token };
}

export async function getUserProfileById(userId: string): Promise<UserProfile | null> {
  if (!isDatabaseConnected()) return null;
  const userDoc = await UserModel.findById(userId);
  if (!userDoc || !userDoc.isActive) return null;

  return toUserProfile(userDoc);
}
