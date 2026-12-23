import type { NextFunction, Request, Response } from 'express';
import type { ContainerAction } from '@docker-universe/shared';
import { isDatabaseConnected } from '../config/database.js';
import { recordAuditLog } from '../services/auth/AuditService.js';
import { dockerAdapter, dockerDiscoveryService } from '../services/docker/index.js';
import { metricsPersistenceService } from '../services/monitoring/MetricsPersistenceService.js';
import { realtimeMonitorService } from '../services/monitoring/RealtimeMonitorService.js';
import { ValidationError } from '../utils/errors.js';

export async function healthController(_req: Request, res: Response): Promise<void> {
  const dockerConnected = await dockerAdapter.ping();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    databaseConnected: isDatabaseConnected(),
    docker: {
      connected: dockerConnected,
      adapter: dockerAdapter.mode,
      readOnly: dockerAdapter.readOnly,
    },
  });
}

export async function listHostsController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const hostInfo = await dockerAdapter.getHostInfo();
    res.json({ hosts: [hostInfo] });
  } catch (err) {
    next(err);
  }
}

export async function overviewController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const overview = await dockerDiscoveryService.getOverview();
    res.json(overview);
  } catch (err) {
    next(err);
  }
}

export async function listStacksController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await dockerDiscoveryService.listStacks();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function getStackDetailController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const name = String(req.params.name);
    const detail = await dockerDiscoveryService.getStackDetail(name);
    res.json(detail);
  } catch (err) {
    next(err);
  }
}

export async function listContainersController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    let containers = await dockerAdapter.listContainers(true);
    const { search, state, stack } = req.query as {
      search?: string;
      state?: string;
      stack?: string;
    };

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      containers = containers.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.shortId.toLowerCase().includes(q) ||
          c.image.toLowerCase().includes(q) ||
          (c.stackName?.toLowerCase().includes(q) ?? false),
      );
    }

    if (state && state !== 'all') {
      if (state === 'stopped') {
        containers = containers.filter(
          (c) => c.state === 'exited' || c.state === 'dead' || c.state === 'created',
        );
      } else if (state === 'unhealthy') {
        containers = containers.filter((c) => c.health === 'unhealthy');
      } else {
        containers = containers.filter((c) => c.state === state);
      }
    }

    if (stack) {
      containers =
        stack === '__unassigned__'
          ? containers.filter((c) => !c.stackName)
          : containers.filter((c) => c.stackName === stack);
    }

    res.json({ containers });
  } catch (err) {
    next(err);
  }
}

export async function getContainerDetailController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = String(req.params.id);
    const detail = await dockerAdapter.inspectContainer(id);
    res.json(detail);
  } catch (err) {
    next(err);
  }
}

export async function getContainerStatsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = String(req.params.id);
    const hours = Number(req.query.hours ?? 1);
    const [current, history] = await Promise.all([
      dockerAdapter.getContainerStats(id).catch(() => null),
      metricsPersistenceService.getContainerHistory(id, hours),
    ]);
    res.json({ current, history });
  } catch (err) {
    next(err);
  }
}

export async function getContainerLogsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = String(req.params.id);
    const { tail, since, search, stream } = req.query as {
      tail?: number;
      since?: number;
      search?: string;
      stream?: 'all' | 'stdout' | 'stderr';
    };

    const lines = await dockerAdapter.getContainerLogs(id, {
      tail: Number(tail ?? 200),
      since: since ? Number(since) : undefined,
      search,
      stream: stream ?? 'all',
    });

    res.json({ containerId: id, lines });
  } catch (err) {
    next(err);
  }
}

const DISRUPTIVE_ACTIONS = new Set<ContainerAction>(['stop', 'restart', 'pause']);

export function makeContainerActionController(action: ContainerAction) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const id = String(req.params.id);
    const { confirm, timeoutSeconds } = (req.body ?? {}) as {
      confirm?: boolean;
      timeoutSeconds?: number;
    };

    try {
      if (DISRUPTIVE_ACTIONS.has(action) && confirm !== true) {
        throw new ValidationError(
          `Action '${action}' is disruptive and requires explicit confirmation (confirm: true).`,
        );
      }

      let targetName = id;
      try {
        const info = await dockerAdapter.inspectContainer(id);
        targetName = info.name;
      } catch {
        // Proceed to let performContainerAction handle missing container error
      }

      await dockerAdapter.performContainerAction(id, action, timeoutSeconds ?? 10);

      if (req.user) {
        await recordAuditLog({
          userId: req.user.sub,
          username: req.user.username,
          role: req.user.role,
          action: `container.${action}`,
          targetType: 'container',
          targetId: id,
          targetName,
          hostId: dockerAdapter.hostId,
          status: 'success',
          details: `Executed ${action} on container ${targetName}`,
          ipAddress: req.ip || '',
        });
      }

      void realtimeMonitorService.pollContainers();
      void realtimeMonitorService.pollOverview();

      res.json({ ok: true, action, containerId: id });
    } catch (err) {
      if (req.user) {
        await recordAuditLog({
          userId: req.user.sub,
          username: req.user.username,
          role: req.user.role,
          action: `container.${action}`,
          targetType: 'container',
          targetId: id,
          targetName: id,
          hostId: dockerAdapter.hostId,
          status: 'failure',
          details: err instanceof Error ? err.message : 'Action failed',
          ipAddress: req.ip || '',
        });
      }
      next(err);
    }
  };
}

export async function listNetworksController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const networks = await dockerAdapter.listNetworks();
    res.json({ networks, readOnly: true });
  } catch (err) {
    next(err);
  }
}

export async function getNetworkDetailController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = String(req.params.id);
    const detail = await dockerAdapter.inspectNetwork(id);
    res.json(detail);
  } catch (err) {
    next(err);
  }
}

export async function listVolumesController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const volumes = await dockerAdapter.listVolumes();
    res.json({ volumes, autoDeleteDisabled: true });
  } catch (err) {
    next(err);
  }
}

export async function getVolumeDetailController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const name = String(req.params.name);
    const detail = await dockerAdapter.inspectVolume(name);
    res.json(detail);
  } catch (err) {
    next(err);
  }
}

export async function listImagesController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const images = await dockerAdapter.listImages();
    res.json({ images });
  } catch (err) {
    next(err);
  }
}

export async function hostMetricsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const hours = Number(req.query.hours ?? 1);
    const [current, history] = await Promise.all([
      dockerAdapter.getHostMetrics(),
      metricsPersistenceService.getHostHistory(dockerAdapter.hostId, hours),
    ]);
    res.json({ current, history });
  } catch (err) {
    next(err);
  }
}

export async function eventsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const limit = Number(req.query.limit ?? 100);
    const type = String(req.query.type ?? 'all');
    const events = realtimeMonitorService.getRecentEvents(limit, type);
    res.json({ events });
  } catch (err) {
    next(err);
  }
}
