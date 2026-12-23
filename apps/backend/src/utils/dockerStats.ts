import type { ContainerHealthStatus, ContainerState, ContainerStats } from '@docker-universe/shared';

export interface RawDockerStats {
  read?: string;
  cpu_stats?: {
    cpu_usage?: {
      total_usage?: number;
      percpu_usage?: number[];
    };
    system_cpu_usage?: number;
    online_cpus?: number;
  };
  precpu_stats?: {
    cpu_usage?: {
      total_usage?: number;
    };
    system_cpu_usage?: number;
  };
  memory_stats?: {
    usage?: number;
    limit?: number;
    stats?: {
      cache?: number;
      inactive_file?: number;
      total_inactive_file?: number;
    };
  };
  networks?: Record<
    string,
    {
      rx_bytes?: number;
      tx_bytes?: number;
    }
  >;
  blkio_stats?: {
    io_service_bytes_recursive?: Array<{
      op?: string;
      value?: number;
    }>;
  };
  pids_stats?: {
    current?: number;
  };
}

export function calculateCpuPercent(raw: RawDockerStats): number {
  const cpuTotal = raw.cpu_stats?.cpu_usage?.total_usage ?? 0;
  const preCpuTotal = raw.precpu_stats?.cpu_usage?.total_usage ?? 0;
  const systemCpu = raw.cpu_stats?.system_cpu_usage ?? 0;
  const preSystemCpu = raw.precpu_stats?.system_cpu_usage ?? 0;

  const cpuDelta = cpuTotal - preCpuTotal;
  const systemDelta = systemCpu - preSystemCpu;

  if (cpuDelta <= 0 || systemDelta <= 0) {
    return 0;
  }

  const onlineCpus =
    raw.cpu_stats?.online_cpus ??
    raw.cpu_stats?.cpu_usage?.percpu_usage?.length ??
    1;

  const percent = (cpuDelta / systemDelta) * Math.max(1, onlineCpus) * 100;
  return Number(Math.min(Math.max(percent, 0), onlineCpus * 100).toFixed(2));
}

export function calculateMemoryStats(raw: RawDockerStats): {
  usageBytes: number;
  limitBytes: number;
  percent: number;
} {
  const rawUsage = raw.memory_stats?.usage ?? 0;
  const cache =
    raw.memory_stats?.stats?.inactive_file ??
    raw.memory_stats?.stats?.total_inactive_file ??
    raw.memory_stats?.stats?.cache ??
    0;

  const usageBytes = Math.max(0, rawUsage - cache);
  const limitBytes = Math.max(0, raw.memory_stats?.limit ?? 0);
  const percent = limitBytes > 0 ? Number(((usageBytes / limitBytes) * 100).toFixed(2)) : 0;

  return { usageBytes, limitBytes, percent };
}

export function normalizeContainerStats(containerId: string, raw: RawDockerStats): ContainerStats {
  const cpuPercent = calculateCpuPercent(raw);
  const mem = calculateMemoryStats(raw);

  let networkRxBytes = 0;
  let networkTxBytes = 0;
  if (raw.networks) {
    for (const iface of Object.values(raw.networks)) {
      networkRxBytes += iface.rx_bytes ?? 0;
      networkTxBytes += iface.tx_bytes ?? 0;
    }
  }

  let blockReadBytes = 0;
  let blockWriteBytes = 0;
  const blkEntries = raw.blkio_stats?.io_service_bytes_recursive ?? [];
  for (const entry of blkEntries) {
    const op = (entry.op ?? '').toLowerCase();
    const value = entry.value ?? 0;
    if (op === 'read') blockReadBytes += value;
    if (op === 'write') blockWriteBytes += value;
  }

  return {
    containerId,
    timestamp: raw.read || new Date().toISOString(),
    cpuPercent,
    memoryUsageBytes: mem.usageBytes,
    memoryLimitBytes: mem.limitBytes,
    memoryPercent: mem.percent,
    networkRxBytes,
    networkTxBytes,
    blockReadBytes,
    blockWriteBytes,
    pids: raw.pids_stats?.current ?? 0,
  };
}

export function normalizeContainerState(rawState?: string): ContainerState {
  const s = (rawState ?? '').toLowerCase();
  if (
    s === 'created' ||
    s === 'running' ||
    s === 'paused' ||
    s === 'restarting' ||
    s === 'removing' ||
    s === 'exited' ||
    s === 'dead'
  ) {
    return s;
  }
  return 'unknown';
}

export function extractHealthFromStatusText(statusText?: string): ContainerHealthStatus {
  const s = (statusText ?? '').toLowerCase();
  if (s.includes('(healthy)')) return 'healthy';
  if (s.includes('(unhealthy)')) return 'unhealthy';
  if (s.includes('(health: starting)')) return 'starting';
  return 'none';
}

export function computeUptimeSeconds(startedAt?: string | null, state?: ContainerState): number | null {
  if (state !== 'running' || !startedAt) return null;
  const ts = Date.parse(startedAt);
  if (Number.isNaN(ts) || ts <= 0) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / 1000));
}

export function splitImageTag(imageRef: string): { image: string; tag: string } {
  if (!imageRef) return { image: 'unknown', tag: 'latest' };
  const withoutDigest = imageRef.split('@')[0] ?? imageRef;
  const lastSlash = withoutDigest.lastIndexOf('/');
  const lastColon = withoutDigest.lastIndexOf(':');
  if (lastColon > lastSlash) {
    return {
      image: withoutDigest.slice(0, lastColon),
      tag: withoutDigest.slice(lastColon + 1) || 'latest',
    };
  }
  return { image: withoutDigest, tag: 'latest' };
}
