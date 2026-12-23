import { describe, expect, it } from 'vitest';
import {
  calculateCpuPercent,
  calculateMemoryStats,
  extractHealthFromStatusText,
  normalizeContainerStats,
  splitImageTag,
} from '../src/utils/dockerStats.js';

describe('dockerStats utilities', () => {
  it('computes accurate CPU percentage across multi-core deltas', () => {
    const pct = calculateCpuPercent({
      cpu_stats: {
        cpu_usage: { total_usage: 500_000_000 },
        system_cpu_usage: 10_000_000_000,
        online_cpus: 4,
      },
      precpu_stats: {
        cpu_usage: { total_usage: 300_000_000 },
        system_cpu_usage: 8_000_000_000,
      },
    });
    // (200M / 2000M) * 4 * 100 = 40%
    expect(pct).toBe(40);
  });

  it('subtracts page cache / inactive_file from container memory usage', () => {
    const mem = calculateMemoryStats({
      memory_stats: {
        usage: 512 * 1024 * 1024,
        limit: 1024 * 1024 * 1024,
        stats: {
          inactive_file: 128 * 1024 * 1024,
        },
      },
    });
    expect(mem.usageBytes).toBe(384 * 1024 * 1024);
    expect(mem.percent).toBe(37.5);
  });

  it('aggregates network RX/TX and block I/O', () => {
    const stats = normalizeContainerStats('abc', {
      networks: {
        eth0: { rx_bytes: 1000, tx_bytes: 2000 },
        eth1: { rx_bytes: 500, tx_bytes: 100 },
      },
      blkio_stats: {
        io_service_bytes_recursive: [
          { op: 'Read', value: 4096 },
          { op: 'Write', value: 8192 },
        ],
      },
      pids_stats: { current: 12 },
    });
    expect(stats.networkRxBytes).toBe(1500);
    expect(stats.networkTxBytes).toBe(2100);
    expect(stats.blockReadBytes).toBe(4096);
    expect(stats.blockWriteBytes).toBe(8192);
    expect(stats.pids).toBe(12);
  });

  it('splits image references with registries and tags cleanly', () => {
    expect(splitImageTag('ghcr.io/org/app:1.2.3')).toEqual({
      image: 'ghcr.io/org/app',
      tag: '1.2.3',
    });
    expect(splitImageTag('localhost:5000/my-service')).toEqual({
      image: 'localhost:5000/my-service',
      tag: 'latest',
    });
  });

  it('extracts health status from Docker status strings', () => {
    expect(extractHealthFromStatusText('Up 3 hours (healthy)')).toBe('healthy');
    expect(extractHealthFromStatusText('Up 2 minutes (unhealthy)')).toBe('unhealthy');
    expect(extractHealthFromStatusText('Up 5 seconds (health: starting)')).toBe('starting');
    expect(extractHealthFromStatusText('Up 10 minutes')).toBe('none');
  });
});
