import type {
  ContainerSummary,
  InfrastructureGraph,
  NetworkSummary,
  OverviewSummary,
  StackDetail,
  StackSummary,
  TopologyEdge,
  TopologyNode,
  VolumeSummary,
} from '@docker-universe/shared';
import { NotFoundError } from '../../utils/errors.js';
import type { DockerAdapter } from './DockerAdapter.js';

export function buildStacksFromContainers(containers: ContainerSummary[]): {
  stacks: StackSummary[];
  unassignedContainers: ContainerSummary[];
} {
  const stackMap = new Map<string, ContainerSummary[]>();
  const unassignedContainers: ContainerSummary[] = [];

  for (const container of containers) {
    if (container.stackName) {
      const existing = stackMap.get(container.stackName) ?? [];
      existing.push(container);
      stackMap.set(container.stackName, existing);
    } else {
      unassignedContainers.push(container);
    }
  }

  const stacks: StackSummary[] = [];
  for (const [name, stackContainers] of stackMap.entries()) {
    const runningCount = stackContainers.filter((c) => c.state === 'running').length;
    const pausedCount = stackContainers.filter((c) => c.state === 'paused').length;
    const stoppedCount = stackContainers.filter(
      (c) => c.state === 'exited' || c.state === 'dead' || c.state === 'created',
    ).length;
    const unhealthyCount = stackContainers.filter((c) => c.health === 'unhealthy').length;

    const networksSet = new Set<string>();
    const volumesSet = new Set<string>();
    let cpuPercent = 0;
    let memoryUsageBytes = 0;
    let memoryLimitBytes = 0;
    let workingDir: string | undefined;
    let configFiles: string | undefined;

    for (const c of stackContainers) {
      for (const n of c.networks) networksSet.add(n);
      for (const m of c.mounts) {
        if (m.type === 'volume' && m.name) volumesSet.add(m.name);
      }
      if (c.stats) {
        cpuPercent += c.stats.cpuPercent;
        memoryUsageBytes += c.stats.memoryUsageBytes;
        memoryLimitBytes += c.stats.memoryLimitBytes;
      }
      if (!workingDir && c.labels['com.docker.compose.project.working_dir']) {
        workingDir = c.labels['com.docker.compose.project.working_dir'];
      }
      if (!configFiles && c.labels['com.docker.compose.project.config_files']) {
        configFiles = c.labels['com.docker.compose.project.config_files'];
      }
    }

    stacks.push({
      name,
      containerCount: stackContainers.length,
      runningCount,
      stoppedCount,
      pausedCount,
      unhealthyCount,
      networks: Array.from(networksSet).sort(),
      volumes: Array.from(volumesSet).sort(),
      cpuPercent: Number(cpuPercent.toFixed(2)),
      memoryUsageBytes,
      memoryLimitBytes,
      workingDir,
      configFiles,
    });
  }

  stacks.sort((a, b) => a.name.localeCompare(b.name));
  unassignedContainers.sort((a, b) => a.name.localeCompare(b.name));
  return { stacks, unassignedContainers };
}

export function buildInfrastructureGraph(
  hostId: string,
  hostName: string,
  containers: ContainerSummary[],
  stacks: StackSummary[],
  networks: NetworkSummary[],
  volumes: VolumeSummary[],
): InfrastructureGraph {
  const nodes: TopologyNode[] = [];
  const edges: TopologyEdge[] = [];

  const hostNodeId = `host:${hostId}`;
  nodes.push({
    id: hostNodeId,
    kind: 'host',
    label: hostName,
    subtitle: `${containers.length} containers • ${stacks.length} stacks`,
    status: 'online',
    resourceId: hostId,
    containerCount: containers.length,
  });

  for (const stack of stacks) {
    const stackNodeId = `stack:${stack.name}`;
    nodes.push({
      id: stackNodeId,
      kind: 'stack',
      label: stack.name,
      subtitle: `${stack.runningCount}/${stack.containerCount} running`,
      status:
        stack.unhealthyCount > 0
          ? 'unhealthy'
          : stack.runningCount === stack.containerCount
            ? 'healthy'
            : 'degraded',
      stackName: stack.name,
      resourceId: stack.name,
      cpuPercent: stack.cpuPercent,
      memoryUsageBytes: stack.memoryUsageBytes,
      containerCount: stack.containerCount,
    });
    edges.push({
      id: `edge:${hostNodeId}->${stackNodeId}`,
      source: hostNodeId,
      target: stackNodeId,
      kind: 'host-link',
    });
  }

  const networkByName = new Map(networks.map((n) => [n.name, n]));
  const addedNetworks = new Set<string>();
  const addedVolumes = new Set<string>();

  for (const net of networks) {
    const netNodeId = `network:${net.id}`;
    addedNetworks.add(net.name);
    nodes.push({
      id: netNodeId,
      kind: 'network',
      label: net.name,
      subtitle: `${net.driver}${net.subnet ? ` (${net.subnet})` : ''}`,
      status: net.internal ? 'internal' : 'bridge',
      resourceId: net.id,
      containerCount: net.connectedContainersCount,
    });
    edges.push({
      id: `edge:${hostNodeId}->${netNodeId}`,
      source: hostNodeId,
      target: netNodeId,
      kind: 'host-link',
    });
  }

  for (const vol of volumes) {
    const volNodeId = `volume:${vol.name}`;
    addedVolumes.add(vol.name);
    nodes.push({
      id: volNodeId,
      kind: 'volume',
      label: vol.name,
      subtitle: vol.driver,
      status: vol.associatedContainersCount > 0 ? 'mounted' : 'unused',
      resourceId: vol.name,
      containerCount: vol.associatedContainersCount,
    });
  }

  for (const c of containers) {
    const containerNodeId = `container:${c.id}`;
    nodes.push({
      id: containerNodeId,
      kind: 'container',
      label: c.name,
      subtitle: `${c.image}:${c.imageTag}`,
      status: c.state,
      health: c.health,
      stackName: c.stackName,
      resourceId: c.id,
      cpuPercent: c.stats?.cpuPercent ?? 0,
      memoryUsageBytes: c.stats?.memoryUsageBytes ?? 0,
      memoryPercent: c.stats?.memoryPercent ?? 0,
    });

    if (c.stackName) {
      edges.push({
        id: `edge:stack:${c.stackName}->${containerNodeId}`,
        source: `stack:${c.stackName}`,
        target: containerNodeId,
        kind: 'stack-membership',
      });
    } else {
      edges.push({
        id: `edge:${hostNodeId}->${containerNodeId}`,
        source: hostNodeId,
        target: containerNodeId,
        kind: 'host-link',
      });
    }

    for (const netName of c.networks) {
      const net = networkByName.get(netName);
      if (net && addedNetworks.has(net.name)) {
        edges.push({
          id: `edge:${containerNodeId}->network:${net.id}`,
          source: containerNodeId,
          target: `network:${net.id}`,
          kind: 'network-link',
          label: net.name,
        });
      }
    }

    for (const mount of c.mounts) {
      if (mount.type === 'volume' && mount.name && addedVolumes.has(mount.name)) {
        edges.push({
          id: `edge:${containerNodeId}->volume:${mount.name}`,
          source: containerNodeId,
          target: `volume:${mount.name}`,
          kind: 'volume-mount',
          label: mount.destination,
        });
      }
    }
  }

  return {
    hostId,
    generatedAt: new Date().toISOString(),
    nodes,
    edges,
  };
}

export class DockerDiscoveryService {
  constructor(private readonly adapter: DockerAdapter) {}

  async getOverview(): Promise<OverviewSummary> {
    const [host, hostMetrics, containers, networks, volumes, images] = await Promise.all([
      this.adapter.getHostInfo(),
      this.adapter.getHostMetrics(),
      this.adapter.listContainers(true),
      this.adapter.listNetworks(),
      this.adapter.listVolumes(),
      this.adapter.listImages(),
    ]);

    const { stacks, unassignedContainers } = buildStacksFromContainers(containers);
    const graph = buildInfrastructureGraph(
      host.id,
      host.name,
      containers,
      stacks,
      networks,
      volumes,
    );

    const runningContainers = containers.filter((c) => c.state === 'running').length;
    const pausedContainers = containers.filter((c) => c.state === 'paused').length;
    const stoppedContainers = containers.filter(
      (c) => c.state === 'exited' || c.state === 'dead' || c.state === 'created',
    ).length;
    const unhealthyContainers = containers.filter((c) => c.health === 'unhealthy').length;

    return {
      host,
      hostMetrics,
      counts: {
        totalStacks: stacks.length,
        totalContainers: containers.length,
        runningContainers,
        stoppedContainers,
        pausedContainers,
        unhealthyContainers,
        unassignedContainers: unassignedContainers.length,
        totalNetworks: networks.length,
        totalVolumes: volumes.length,
        totalImages: images.length,
      },
      stacks,
      unassignedContainers,
      graph,
    };
  }

  async listStacks(): Promise<{ stacks: StackSummary[]; unassignedContainers: ContainerSummary[] }> {
    const containers = await this.adapter.listContainers(true);
    return buildStacksFromContainers(containers);
  }

  async getStackDetail(name: string): Promise<StackDetail> {
    const [containers, allNetworks, allVolumes] = await Promise.all([
      this.adapter.listContainers(true),
      this.adapter.listNetworks(),
      this.adapter.listVolumes(),
    ]);

    const { stacks } = buildStacksFromContainers(containers);
    const summary = stacks.find((s) => s.name === name);
    if (!summary) {
      throw new NotFoundError('Stack', name);
    }

    const stackContainers = containers.filter((c) => c.stackName === name);
    const networkSet = new Set(summary.networks);
    const volumeSet = new Set(summary.volumes);

    return {
      ...summary,
      containers: stackContainers,
      networkDetails: allNetworks.filter((n) => networkSet.has(n.name)),
      volumeDetails: allVolumes.filter((v) => volumeSet.has(v.name)),
    };
  }
}
