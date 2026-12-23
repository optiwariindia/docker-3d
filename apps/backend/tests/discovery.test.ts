import { describe, expect, it } from 'vitest';
import { DockerDiscoveryService } from '../src/services/docker/DockerDiscoveryService.js';
import { MockDockerAdapter } from '../src/services/docker/MockDockerAdapter.js';

describe('DockerDiscoveryService', () => {
  it('groups Compose containers by com.docker.compose.project and isolates unassigned containers', async () => {
    const adapter = new MockDockerAdapter();
    const discovery = new DockerDiscoveryService(adapter);

    const { stacks, unassignedContainers } = await discovery.listStacks();
    expect(stacks.map((s) => s.name)).toEqual([
      'ecommerce-core',
      'edge-gateway',
      'observability',
    ]);
    expect(unassignedContainers.length).toBe(2);
    expect(unassignedContainers.every((c) => c.stackName === null)).toBe(true);
  });

  it('builds a full InfrastructureGraph with host, stacks, containers, networks, and volumes', async () => {
    const adapter = new MockDockerAdapter();
    const discovery = new DockerDiscoveryService(adapter);

    const overview = await discovery.getOverview();
    expect(overview.counts.totalStacks).toBe(3);
    expect(overview.counts.totalContainers).toBe(8);
    expect(overview.counts.unassignedContainers).toBe(2);
    expect(overview.graph.nodes.some((n) => n.kind === 'host')).toBe(true);
    expect(overview.graph.nodes.some((n) => n.kind === 'stack')).toBe(true);
    expect(overview.graph.nodes.some((n) => n.kind === 'network')).toBe(true);
    expect(overview.graph.nodes.some((n) => n.kind === 'volume')).toBe(true);
    expect(overview.graph.edges.some((e) => e.kind === 'network-link')).toBe(true);
  });
});
