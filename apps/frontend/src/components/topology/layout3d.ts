import type { InfrastructureGraph, TopologyNode } from '@docker-universe/shared';

export interface PositionedNode {
  node: TopologyNode;
  position: [number, number, number];
}

export interface StackBuildingMeta {
  footprint: number;
  buildingHeight: number;
  floorStep: number;
  perFloor: 1 | 2 | 4;
  moduleWidth: number;
  moduleDepth: number;
  visibleContainerCount: number;
}

export interface ContainerPlacementMeta {
  inStack: boolean;
  width: number;
  depth: number;
  height: number;
}

export interface Computed3DLayout {
  positions: Map<string, [number, number, number]>;
  positionedNodes: PositionedNode[];
  stackMeta: Map<string, StackBuildingMeta>;
  containerMeta: Map<string, ContainerPlacementMeta>;
}

export interface Layout3DOptions {
  showStopped?: boolean;
}

export function compute3DTopologyLayout(
  graph: InfrastructureGraph,
  options: Layout3DOptions = {},
): Computed3DLayout {
  const showStopped = options.showStopped ?? true;
  const positions = new Map<string, [number, number, number]>();
  const positionedNodes: PositionedNode[] = [];
  const stackMeta = new Map<string, StackBuildingMeta>();
  const containerMeta = new Map<string, ContainerPlacementMeta>();

  const hostNodes = graph.nodes.filter((n) => n.kind === 'host');
  const stackNodes = graph.nodes.filter((n) => n.kind === 'stack');
  const containerNodes = graph.nodes.filter((n) => {
    if (n.kind !== 'container') return false;
    if (!showStopped && n.status !== 'running' && n.status !== 'paused') {
      return false;
    }
    return true;
  });
  const networkNodes = graph.nodes.filter((n) => n.kind === 'network');
  const volumeNodes = graph.nodes.filter((n) => n.kind === 'volume');

  // Central Host Command Citadel anchored at ground level (y = 0)
  for (const host of hostNodes) {
    const pos: [number, number, number] = [0, 0, 0];
    positions.set(host.id, pos);
    positionedNodes.push({ node: host, position: pos });
  }

  // Place Compose Stack Skyscrapers in a city district ring around the Host Citadel
  const stackRadius = Math.max(9.5, stackNodes.length * 2.9);
  stackNodes.forEach((stack, idx) => {
    const angle = (idx / Math.max(1, stackNodes.length)) * Math.PI * 2;
    const x = Math.cos(angle) * stackRadius;
    const z = Math.sin(angle) * stackRadius;
    const stackPos: [number, number, number] = [x, 0, z];
    positions.set(stack.id, stackPos);
    positionedNodes.push({ node: stack, position: stackPos });

    const members = containerNodes.filter((c) => c.stackName === stack.resourceId);
    const count = members.length;

    const perFloor: 1 | 2 | 4 = count <= 6 ? 1 : count <= 14 ? 2 : 4;
    const floorStep = 0.96;
    const podiumHeight = 0.56;
    const floorCount = Math.max(1, Math.ceil(count / perFloor));

    const footprint = perFloor === 1 ? 2.8 : perFloor === 2 ? 3.5 : 3.7;
    const moduleWidth = perFloor === 1 ? 1.85 : 1.2;
    const moduleDepth = perFloor === 1 ? 1.85 : perFloor === 2 ? 1.75 : 1.2;
    const moduleHeight = 0.72;
    const buildingHeight = podiumHeight + floorCount * floorStep + 0.35;

    stackMeta.set(stack.id, {
      footprint,
      buildingHeight,
      floorStep,
      perFloor,
      moduleWidth,
      moduleDepth,
      visibleContainerCount: count,
    });

    members.forEach((container, mIdx) => {
      const floorIndex = Math.floor(mIdx / perFloor);
      const slotIndex = mIdx % perFloor;

      let offsetX = 0;
      let offsetZ = 0;
      if (perFloor === 2) {
        offsetX = slotIndex === 0 ? -0.72 : 0.72;
      } else if (perFloor === 4) {
        offsetX = slotIndex % 2 === 0 ? -0.72 : 0.72;
        offsetZ = slotIndex < 2 ? -0.72 : 0.72;
      }

      const cy = podiumHeight + floorStep * 0.5 + floorIndex * floorStep;
      const cPos: [number, number, number] = [x + offsetX, cy, z + offsetZ];
      positions.set(container.id, cPos);
      positionedNodes.push({ node: container, position: cPos });
      containerMeta.set(container.id, {
        inStack: true,
        width: moduleWidth,
        depth: moduleDepth,
        height: moduleHeight,
      });
    });
  });

  // Place unassigned standalone containers as low-rise edge server buildings on an outer arc
  const unassigned = containerNodes.filter((c) => !c.stackName);
  const unassignedRadius = stackRadius + 5.6;
  unassigned.forEach((container, idx) => {
    const spread = Math.PI * 0.9;
    const startAngle = -Math.PI * 0.45;
    const angle =
      unassigned.length === 1 ? 0 : startAngle + (idx / (unassigned.length - 1)) * spread;
    const cx = Math.cos(angle) * unassignedRadius;
    const cz = Math.sin(angle) * unassignedRadius;
    const cPos: [number, number, number] = [cx, 0, cz];
    positions.set(container.id, cPos);
    positionedNodes.push({ node: container, position: cPos });
    containerMeta.set(container.id, {
      inStack: false,
      width: 1.25,
      depth: 1.25,
      height: 1.3,
    });
  });

  // Place Docker networks on a translucent sub-surface fiber-optic layer
  const netRadius = Math.max(5.5, networkNodes.length * 1.5);
  networkNodes.forEach((net, idx) => {
    const angle = (idx / Math.max(1, networkNodes.length)) * Math.PI * 2 + Math.PI / 6;
    const nx = Math.cos(angle) * netRadius;
    const nz = Math.sin(angle) * netRadius;
    const pos: [number, number, number] = [nx, -2.2, nz];
    positions.set(net.id, pos);
    positionedNodes.push({ node: net, position: pos });
  });

  // Place Volumes as ground-level industrial storage silos in the outer utility ring
  const volRadius = stackRadius + (unassigned.length > 0 ? 8.2 : 5.2);
  volumeNodes.forEach((vol, idx) => {
    const angle = (idx / Math.max(1, volumeNodes.length)) * Math.PI * 2 + Math.PI / 3;
    const vx = Math.cos(angle) * volRadius;
    const vz = Math.sin(angle) * volRadius;
    const pos: [number, number, number] = [vx, 0, vz];
    positions.set(vol.id, pos);
    positionedNodes.push({ node: vol, position: pos });
  });

  return { positions, positionedNodes, stackMeta, containerMeta };
}
