import { describe, expect, it } from 'vitest';
import type {
  ContainerSummary,
  NetworkSummary,
  StackSummary,
  VolumeSummary,
} from '@docker-universe/shared';
import { computeRackLayout } from '../src/components/stacks/rackLayout';

function makeContainer(overrides: Partial<ContainerSummary>): ContainerSummary {
  return {
    id: 'c1',
    shortId: 'c1',
    name: 'api-gateway',
    image: 'node',
    imageTag: '24-alpine',
    imageId: 'img-1',
    command: 'node server.js',
    createdAt: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    uptimeSeconds: 120,
    state: 'running',
    statusText: 'Up 2 minutes',
    health: 'healthy',
    stackName: 'app-stack',
    composeService: 'api',
    networks: ['app_net'],
    networkAttachments: [],
    mounts: [
      {
        type: 'volume',
        name: 'app_data',
        source: '/var/lib/docker/volumes/app_data/_data',
        destination: '/data',
        mode: 'rw',
        rw: true,
      },
    ],
    ports: [],
    labels: {},
    stats: {
      containerId: 'c1',
      timestamp: new Date().toISOString(),
      cpuPercent: 25,
      memoryUsageBytes: 128 * 1024 * 1024,
      memoryLimitBytes: 512 * 1024 * 1024,
      memoryPercent: 25,
      networkRxBytes: 1000,
      networkTxBytes: 2000,
      blockReadBytes: 0,
      blockWriteBytes: 0,
      pids: 10,
    },
    ...overrides,
  };
}

describe('computeRackLayout', () => {
  it('builds one rack per stack, a standalone rack for unassigned containers, separate network/volume devices, and patch cables', () => {
    const stacks: StackSummary[] = [
      {
        name: 'app-stack',
        containerCount: 1,
        runningCount: 1,
        stoppedCount: 0,
        pausedCount: 0,
        unhealthyCount: 0,
        networks: ['app_net'],
        volumes: ['app_data'],
        cpuPercent: 25,
        memoryUsageBytes: 128 * 1024 * 1024,
        memoryLimitBytes: 512 * 1024 * 1024,
      },
    ];

    const c1 = makeContainer({ id: 'c1', name: 'api-gateway', stackName: 'app-stack' });
    const standalone = makeContainer({
      id: 'c2',
      name: 'redis-standalone',
      stackName: null,
      composeService: null,
      mounts: [],
    });

    const networks: NetworkSummary[] = [
      {
        id: 'net-1',
        shortId: 'net-1',
        name: 'app_net',
        driver: 'bridge',
        scope: 'local',
        internal: false,
        attachable: true,
        ingress: false,
        enableIPv6: false,
        subnet: '172.20.0.0/16',
        gateway: '172.20.0.1',
        ipamDriver: 'default',
        ipamConfigs: [],
        connectedContainersCount: 2,
        connectedContainerIds: ['c1', 'c2'],
        labels: {},
        createdAt: null,
      },
    ];

    const volumes: VolumeSummary[] = [
      {
        name: 'app_data',
        driver: 'local',
        mountpoint: '/var/lib/docker/volumes/app_data/_data',
        scope: 'local',
        createdAt: null,
        labels: {},
        associatedContainersCount: 1,
        associatedContainerNames: ['api-gateway'],
        usageBytes: null,
        refCount: 1,
      },
    ];

    const layout = computeRackLayout({
      stacks,
      containers: [c1, standalone],
      unassignedContainers: [standalone],
      networks,
      volumes,
      showStandalone: true,
    });

    expect(layout.racks).toHaveLength(2);
    expect(layout.racks[0]?.name).toBe('app-stack');
    expect(layout.racks[0]?.isStandalone).toBe(false);
    expect(layout.racks[1]?.isStandalone).toBe(true);

    // Network switch sits on left wing, volume NAS on right wing (separate devices)
    expect(layout.networkDevices).toHaveLength(1);
    expect(layout.volumeDevices).toHaveLength(1);
    expect(layout.networkDevices[0]!.position[0]).toBeLessThan(layout.racks[0]!.position[0]);
    expect(layout.volumeDevices[0]!.position[0]).toBeGreaterThan(layout.racks[1]!.position[0]);

    // 2 network cables (c1 + c2 -> app_net) and 1 volume cable (c1 -> app_data)
    const netCables = layout.cables.filter((c) => c.kind === 'network');
    const volCables = layout.cables.filter((c) => c.kind === 'volume');
    expect(netCables).toHaveLength(2);
    expect(volCables).toHaveLength(1);
  });
});
