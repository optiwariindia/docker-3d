import type { NextFunction, Request, Response } from 'express';
import { isDatabaseConnected } from '../config/database.js';
import { env } from '../config/env.js';
import { AppSettingsModel } from '../models/AppSettings.js';
import { DockerHostModel } from '../models/DockerHost.js';
import { listAuditLogs, recordAuditLog } from '../services/auth/AuditService.js';

export async function getSettingsController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!isDatabaseConnected()) {
      res.json({
        id: 'default',
        monitoring: {
          statsIntervalMs: env.POLL_STATS_INTERVAL_MS,
          containersIntervalMs: env.POLL_CONTAINERS_INTERVAL_MS,
          topologyIntervalMs: env.POLL_TOPOLOGY_INTERVAL_MS,
          metricsRetentionDays: env.METRICS_RETENTION_DAYS,
          auditRetentionDays: env.AUDIT_RETENTION_DAYS,
          enable3DByDefault: true,
          defaultLogTailLines: 200,
        },
        updatedAt: new Date().toISOString(),
        updatedBy: 'system',
      });
      return;
    }

    const doc = await AppSettingsModel.findOne({ key: 'global' });
    res.json({
      id: doc ? String(doc._id) : 'global',
      monitoring: doc?.monitoring ?? {
        statsIntervalMs: env.POLL_STATS_INTERVAL_MS,
        containersIntervalMs: env.POLL_CONTAINERS_INTERVAL_MS,
        topologyIntervalMs: env.POLL_TOPOLOGY_INTERVAL_MS,
        metricsRetentionDays: env.METRICS_RETENTION_DAYS,
        auditRetentionDays: env.AUDIT_RETENTION_DAYS,
        enable3DByDefault: true,
        defaultLogTailLines: 200,
      },
      updatedAt: doc?.updatedAt?.toISOString() ?? new Date().toISOString(),
      updatedBy: doc?.updatedBy ?? 'system',
    });
  } catch (err) {
    next(err);
  }
}

export async function updateSettingsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { monitoring } = req.body as { monitoring: Record<string, unknown> };
    const updatedBy = req.user?.username ?? 'system';

    const doc = await AppSettingsModel.findOneAndUpdate(
      { key: 'global' },
      { $set: { monitoring, updatedBy } },
      { new: true, upsert: true },
    );

    if (req.user) {
      await recordAuditLog({
        userId: req.user.sub,
        username: req.user.username,
        role: req.user.role,
        action: 'settings.update',
        targetType: 'settings',
        targetId: 'global',
        targetName: 'Application Settings',
        status: 'success',
        details: 'Updated monitoring preferences',
        ipAddress: req.ip || '',
      });
    }

    res.json({
      id: String(doc._id),
      monitoring: doc.monitoring,
      updatedAt: doc.updatedAt.toISOString(),
      updatedBy: doc.updatedBy,
    });
  } catch (err) {
    next(err);
  }
}

export async function listHostConfigsController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!isDatabaseConnected()) {
      res.json({ hosts: [] });
      return;
    }
    const docs = await DockerHostModel.find().sort({ isDefault: -1, name: 1 }).lean();
    res.json({
      hosts: docs.map((d) => ({
        id: d.hostId,
        name: d.name,
        mode: d.mode,
        endpoint: d.endpoint,
        isDefault: d.isDefault,
        isEnabled: d.isEnabled,
        readOnly: d.readOnly,
        description: d.description,
        createdAt: new Date(d.createdAt).toISOString(),
        updatedAt: new Date(d.updatedAt).toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function listAuditLogsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 25);
    const result = await listAuditLogs(page, limit);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
