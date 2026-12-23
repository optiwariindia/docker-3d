import type { ContainerStats, ContainerStatsPoint, HostMetrics } from '@docker-universe/shared';
import { isDatabaseConnected } from '../../config/database.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { MetricSnapshotModel } from '../../models/MetricSnapshot.js';

interface MetricAccumulator {
  scope: 'host' | 'container';
  hostId: string;
  targetId: string;
  cpuSum: number;
  memUsageSum: number;
  memLimitLast: number;
  memPercentSum: number;
  rxLast: number;
  txLast: number;
  blkReadLast: number;
  blkWriteLast: number;
  count: number;
}

const MAX_MEMORY_POINTS = 120;

export class MetricsPersistenceService {
  private accumulators = new Map<string, MetricAccumulator>();
  private recentContainerPoints = new Map<string, ContainerStatsPoint[]>();
  private recentHostPoints: Array<{
    timestamp: string;
    cpuUsagePercent: number;
    memoryUsagePercent: number;
    memoryUsedBytes: number;
    diskUsagePercent: number;
  }> = [];

  recordContainerSample(hostId: string, stats: ContainerStats): void {
    const key = `container:${hostId}:${stats.containerId}`;
    const existing = this.accumulators.get(key) ?? {
      scope: 'container' as const,
      hostId,
      targetId: stats.containerId,
      cpuSum: 0,
      memUsageSum: 0,
      memLimitLast: stats.memoryLimitBytes,
      memPercentSum: 0,
      rxLast: stats.networkRxBytes,
      txLast: stats.networkTxBytes,
      blkReadLast: stats.blockReadBytes,
      blkWriteLast: stats.blockWriteBytes,
      count: 0,
    };

    existing.cpuSum += stats.cpuPercent;
    existing.memUsageSum += stats.memoryUsageBytes;
    existing.memLimitLast = stats.memoryLimitBytes;
    existing.memPercentSum += stats.memoryPercent;
    existing.rxLast = stats.networkRxBytes;
    existing.txLast = stats.networkTxBytes;
    existing.blkReadLast = stats.blockReadBytes;
    existing.blkWriteLast = stats.blockWriteBytes;
    existing.count += 1;
    this.accumulators.set(key, existing);

    const ring = this.recentContainerPoints.get(stats.containerId) ?? [];
    ring.push({
      timestamp: stats.timestamp,
      cpuPercent: stats.cpuPercent,
      memoryUsageBytes: stats.memoryUsageBytes,
      memoryPercent: stats.memoryPercent,
      networkRxBytes: stats.networkRxBytes,
      networkTxBytes: stats.networkTxBytes,
      blockReadBytes: stats.blockReadBytes,
      blockWriteBytes: stats.blockWriteBytes,
    });
    if (ring.length > MAX_MEMORY_POINTS) {
      ring.shift();
    }
    this.recentContainerPoints.set(stats.containerId, ring);
  }

  recordHostSample(metrics: HostMetrics): void {
    const key = `host:${metrics.hostId}:host`;
    const existing = this.accumulators.get(key) ?? {
      scope: 'host' as const,
      hostId: metrics.hostId,
      targetId: 'host',
      cpuSum: 0,
      memUsageSum: 0,
      memLimitLast: metrics.memoryTotalBytes,
      memPercentSum: 0,
      rxLast: 0,
      txLast: 0,
      blkReadLast: 0,
      blkWriteLast: 0,
      count: 0,
    };

    existing.cpuSum += metrics.cpuUsagePercent;
    existing.memUsageSum += metrics.memoryUsedBytes;
    existing.memLimitLast = metrics.memoryTotalBytes;
    existing.memPercentSum += metrics.memoryUsagePercent;
    existing.count += 1;
    this.accumulators.set(key, existing);

    this.recentHostPoints.push({
      timestamp: metrics.timestamp,
      cpuUsagePercent: metrics.cpuUsagePercent,
      memoryUsagePercent: metrics.memoryUsagePercent,
      memoryUsedBytes: metrics.memoryUsedBytes,
      diskUsagePercent: metrics.diskUsagePercent,
    });
    if (this.recentHostPoints.length > MAX_MEMORY_POINTS) {
      this.recentHostPoints.shift();
    }
  }

  async flushAggregatedBuckets(retentionDays = env.METRICS_RETENTION_DAYS): Promise<void> {
    if (this.accumulators.size === 0) return;

    const snapshot = Array.from(this.accumulators.values());
    this.accumulators.clear();

    if (!isDatabaseConnected()) return;

    const now = new Date();
    const bucketStart = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
    const expiresAt = new Date(now.getTime() + retentionDays * 86400_000);

    try {
      const docs = snapshot.map((acc) => ({
        scope: acc.scope,
        hostId: acc.hostId,
        targetId: acc.targetId,
        bucketStart,
        cpuPercent: Number((acc.cpuSum / acc.count).toFixed(2)),
        memoryUsageBytes: Math.round(acc.memUsageSum / acc.count),
        memoryLimitBytes: acc.memLimitLast,
        memoryPercent: Number((acc.memPercentSum / acc.count).toFixed(2)),
        networkRxBytes: acc.rxLast,
        networkTxBytes: acc.txLast,
        blockReadBytes: acc.blkReadLast,
        blockWriteBytes: acc.blkWriteLast,
        sampleCount: acc.count,
        expiresAt,
      }));

      await MetricSnapshotModel.insertMany(docs, { ordered: false });
    } catch (err) {
      logger.error({ err }, 'Failed to flush aggregated metric snapshots to MongoDB');
    }
  }

  async getContainerHistory(containerId: string, hours = 1): Promise<ContainerStatsPoint[]> {
    const inMemory = this.recentContainerPoints.get(containerId) ?? [];
    if (!isDatabaseConnected()) {
      return inMemory;
    }

    const since = new Date(Date.now() - hours * 3600_000);
    const docs = await MetricSnapshotModel.find({
      scope: 'container',
      targetId: containerId,
      bucketStart: { $gte: since },
    })
      .sort({ bucketStart: 1 })
      .limit(500)
      .lean();

    if (docs.length === 0) {
      return inMemory;
    }

    const dbPoints: ContainerStatsPoint[] = docs.map((d) => ({
      timestamp: new Date(d.bucketStart).toISOString(),
      cpuPercent: d.cpuPercent,
      memoryUsageBytes: d.memoryUsageBytes,
      memoryPercent: d.memoryPercent,
      networkRxBytes: d.networkRxBytes,
      networkTxBytes: d.networkTxBytes,
      blockReadBytes: d.blockReadBytes,
      blockWriteBytes: d.blockWriteBytes,
    }));

    return hours <= 0.5 && inMemory.length > dbPoints.length ? inMemory : dbPoints;
  }

  async getHostHistory(
    hostId: string,
    hours = 1,
  ): Promise<
    Array<{
      timestamp: string;
      cpuUsagePercent: number;
      memoryUsagePercent: number;
      memoryUsedBytes: number;
    }>
  > {
    if (!isDatabaseConnected()) {
      return this.recentHostPoints;
    }

    const since = new Date(Date.now() - hours * 3600_000);
    const docs = await MetricSnapshotModel.find({
      scope: 'host',
      hostId,
      bucketStart: { $gte: since },
    })
      .sort({ bucketStart: 1 })
      .limit(500)
      .lean();

    if (docs.length === 0) {
      return this.recentHostPoints;
    }

    return docs.map((d) => ({
      timestamp: new Date(d.bucketStart).toISOString(),
      cpuUsagePercent: d.cpuPercent,
      memoryUsagePercent: d.memoryPercent,
      memoryUsedBytes: d.memoryUsageBytes,
    }));
  }
}

export const metricsPersistenceService = new MetricsPersistenceService();
