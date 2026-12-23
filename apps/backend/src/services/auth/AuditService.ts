import type { AuditLogEntry, UserRole } from '@docker-universe/shared';
import { isDatabaseConnected } from '../../config/database.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AuditLogModel } from '../../models/AuditLog.js';

export interface CreateAuditInput {
  userId: string;
  username: string;
  role: UserRole;
  action: string;
  targetType: AuditLogEntry['targetType'];
  targetId: string;
  targetName: string;
  hostId?: string;
  status: 'success' | 'failure';
  details?: string;
  ipAddress?: string;
}

export async function recordAuditLog(input: CreateAuditInput): Promise<void> {
  if (!isDatabaseConnected()) {
    logger.info({ audit: input }, 'Audit event (DB disconnected)');
    return;
  }

  try {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + env.AUDIT_RETENTION_DAYS * 86400_000);
    await AuditLogModel.create({
      userId: input.userId,
      username: input.username,
      role: input.role,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      targetName: input.targetName,
      hostId: input.hostId ?? 'local-docker',
      status: input.status,
      details: input.details ?? '',
      ipAddress: input.ipAddress ?? '',
      timestamp: now,
      expiresAt,
    });
  } catch (err) {
    logger.error({ err, action: input.action }, 'Failed to persist audit log');
  }
}

export async function listAuditLogs(
  page = 1,
  limit = 25,
): Promise<{ items: AuditLogEntry[]; total: number; page: number; limit: number }> {
  if (!isDatabaseConnected()) {
    return { items: [], total: 0, page, limit };
  }

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    AuditLogModel.find().sort({ timestamp: -1 }).skip(skip).limit(limit).lean(),
    AuditLogModel.countDocuments(),
  ]);

  const items: AuditLogEntry[] = docs.map((doc) => ({
    id: String(doc._id),
    userId: doc.userId,
    username: doc.username,
    role: doc.role,
    action: doc.action,
    targetType: doc.targetType,
    targetId: doc.targetId,
    targetName: doc.targetName,
    hostId: doc.hostId,
    status: doc.status,
    details: doc.details,
    ipAddress: doc.ipAddress,
    timestamp: new Date(doc.timestamp).toISOString(),
  }));

  return { items, total, page, limit };
}
