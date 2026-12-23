import type {
  ContainerSummary,
  NetworkSummary,
  StackSummary,
  VolumeSummary,
} from '@docker-universe/shared';

export const RACK_WIDTH = 4.2;
export const RACK_DEPTH = 2.6;
export const RACK_GAP_X = 2.2;
export const SERVER_WIDTH = 3.62;
export const SERVER_HEIGHT = 0.78;
export const SERVER_DEPTH = 2.1;
export const SLOT_STEP = 1.02;
export const RACK_BASE_HEIGHT = 0.42;
export const RACK_TOP_HEIGHT = 0.36;
export const RACK_MIN_SLOTS = 3;

export const SWITCH_WIDTH = 2.8;
export const SWITCH_HEIGHT = 0.62;
export const SWITCH_DEPTH = 1.35;

export const NAS_WIDTH = 1.65;
export const NAS_HEIGHT = 1.7;
export const NAS_DEPTH = 1.75;

export type Vec3 = [number, number, number];

export interface ServerSlotLayout {
  container: ContainerSummary;
  rackName: string;
  slotIndex: number;
  /** Local position relative to rack group */
  localPosition: Vec3;
  /** World position of the center of the server blade */
  worldPosition: Vec3;
  /** World anchor point for left NIC/network cable sockets */
  nicAnchor: Vec3;
  /** World anchor point for right storage/volume cable sockets */
  storageAnchor: Vec3;
  volumeNames: string[];
}

export interface RackLayout {
  id: string;
  name: string;
  isStandalone: boolean;
  position: Vec3;
  height: number;
  slots: number;
  status: 'healthy' | 'degraded' | 'unhealthy';
  cpuPercent: number;
  memoryUsageBytes: number;
  runningCount: number;
  containerCount: number;
  servers: ServerSlotLayout[];
}

export interface NetworkDeviceLayout {
  id: string;
  network: NetworkSummary;
  position: Vec3;
  rotationY: number;
  portAnchor: Vec3;
  connectedContainerIds: string[];
}

export interface VolumeDeviceLayout {
  id: string;
  volume: VolumeSummary;
  position: Vec3;
  rotationY: number;
  portAnchor: Vec3;
  connectedContainerIds: string[];
}

export interface CableConnection {
  id: string;
  kind: 'network' | 'volume';
  from: Vec3;
  to: Vec3;
  control1: Vec3;
  control2: Vec3;
  color: string;
  containerId: string;
  deviceId: string;
  label: string;
}

export interface ComputedRackSceneLayout {
  racks: RackLayout[];
  networkDevices: NetworkDeviceLayout[];
  volumeDevices: VolumeDeviceLayout[];
  cables: CableConnection[];
  boundsCenter: Vec3;
  recommendedCameraDistance: number;
}

export function computeRackLayout(params: {
  stacks: StackSummary[];
  containers: ContainerSummary[];
  unassignedContainers: ContainerSummary[];
  networks: NetworkSummary[];
  volumes: VolumeSummary[];
  showStandalone?: boolean;
}): ComputedRackSceneLayout {
  const {
    stacks,
    containers,
    unassignedContainers,
    networks,
    volumes,
    showStandalone = true,
  } = params;

  const rackEntries: Array<{
    id: string;
    name: string;
    isStandalone: boolean;
    members: ContainerSummary[];
    status: 'healthy' | 'degraded' | 'unhealthy';
    cpuPercent: number;
    memoryUsageBytes: number;
    runningCount: number;
  }> = [];

  for (const stack of stacks) {
    const members = containers
      .filter((c) => c.stackName === stack.name)
      .sort((a, b) => a.name.localeCompare(b.name));

    const status: 'healthy' | 'degraded' | 'unhealthy' =
      stack.unhealthyCount > 0
        ? 'unhealthy'
        : stack.runningCount === stack.containerCount
          ? 'healthy'
          : 'degraded';

    rackEntries.push({
      id: `rack:${stack.name}`,
      name: stack.name,
      isStandalone: false,
      members,
      status,
      cpuPercent: stack.cpuPercent,
      memoryUsageBytes: stack.memoryUsageBytes,
      runningCount: stack.runningCount,
    });
  }

  if (showStandalone && unassignedContainers.length > 0) {
    const runningCount = unassignedContainers.filter((c) => c.state === 'running').length;
    const unhealthyCount = unassignedContainers.filter((c) => c.health === 'unhealthy').length;
    const cpuPercent = unassignedContainers.reduce((acc, c) => acc + (c.stats?.cpuPercent ?? 0), 0);
    const memoryUsageBytes = unassignedContainers.reduce(
      (acc, c) => acc + (c.stats?.memoryUsageBytes ?? 0),
      0,
    );

    rackEntries.push({
      id: 'rack:__standalone__',
      name: 'Unassigned',
      isStandalone: true,
      members: [...unassignedContainers].sort((a, b) => a.name.localeCompare(b.name)),
      status:
        unhealthyCount > 0
          ? 'unhealthy'
          : runningCount === unassignedContainers.length
            ? 'healthy'
            : 'degraded',
      cpuPercent: Number(cpuPercent.toFixed(2)),
      memoryUsageBytes,
      runningCount,
    });
  }

  const count = rackEntries.length;
  const maxPerRow = 4;
  const rowGapZ = 6.2;
  const totalRows = Math.max(1, Math.ceil(count / maxPerRow));

  const racks: RackLayout[] = [];
  const serverByContainerId = new Map<string, ServerSlotLayout>();

  let maxRowWidth = RACK_WIDTH;
  let maxRackHeight = RACK_BASE_HEIGHT + RACK_MIN_SLOTS * SLOT_STEP + RACK_TOP_HEIGHT;

  rackEntries.forEach((entry, idx) => {
    const row = Math.floor(idx / maxPerRow);
    const col = idx % maxPerRow;
    const itemsInRow = Math.min(maxPerRow, count - row * maxPerRow);
    const rowWidth = itemsInRow * RACK_WIDTH + Math.max(0, itemsInRow - 1) * RACK_GAP_X;
    if (rowWidth > maxRowWidth) maxRowWidth = rowWidth;

    const x = -rowWidth / 2 + RACK_WIDTH / 2 + col * (RACK_WIDTH + RACK_GAP_X);
    const z = -((totalRows - 1) * rowGapZ) / 2 + row * rowGapZ - 0.8;

    const slots = Math.max(RACK_MIN_SLOTS, entry.members.length);
    const height = RACK_BASE_HEIGHT + slots * SLOT_STEP + RACK_TOP_HEIGHT + 0.3;
    if (height > maxRackHeight) maxRackHeight = height;

    const servers: ServerSlotLayout[] = entry.members.map((container, slotIdx) => {
      const localY = RACK_BASE_HEIGHT + 0.2 + slotIdx * SLOT_STEP + SERVER_HEIGHT / 2;
      const localPosition: Vec3 = [0, localY, 0];
      const worldPosition: Vec3 = [x, localY, z];
      const nicAnchor: Vec3 = [x - SERVER_WIDTH / 2 - 0.06, localY - 0.05, z + SERVER_DEPTH * 0.22];
      const storageAnchor: Vec3 = [
        x + SERVER_WIDTH / 2 + 0.06,
        localY - 0.05,
        z + SERVER_DEPTH * 0.22,
      ];
      const volumeNames = container.mounts
        .filter((m) => m.type === 'volume' && Boolean(m.name))
        .map((m) => String(m.name));

      const slot: ServerSlotLayout = {
        container,
        rackName: entry.name,
        slotIndex: slotIdx,
        localPosition,
        worldPosition,
        nicAnchor,
        storageAnchor,
        volumeNames,
      };
      serverByContainerId.set(container.id, slot);
      return slot;
    });

    racks.push({
      id: entry.id,
      name: entry.name,
      isStandalone: entry.isStandalone,
      position: [x, 0, z],
      height,
      slots,
      status: entry.status,
      cpuPercent: entry.cpuPercent,
      memoryUsageBytes: entry.memoryUsageBytes,
      runningCount: entry.runningCount,
      containerCount: entry.members.length,
      servers,
    });
  });

  // Determine active networks & volumes connected to visible servers
  const visibleContainerIds = new Set(serverByContainerId.keys());
  const usedNetworkNames = new Set<string>();
  const usedVolumeNames = new Set<string>();
  for (const s of serverByContainerId.values()) {
    for (const n of s.container.networks) usedNetworkNames.add(n);
    for (const v of s.volumeNames) usedVolumeNames.add(v);
  }

  const visibleNetworks = networks.filter((n) => usedNetworkNames.has(n.name));
  const visibleVolumes = volumes.filter((v) => usedVolumeNames.has(v.name));

  // Position Network Switches on the LEFT wing, slightly angled inward toward racks
  const leftWingX = -maxRowWidth / 2 - 4.8;
  const networkDevices: NetworkDeviceLayout[] = visibleNetworks.map((net, idx) => {
    const spreadZ = Math.max(2.9, visibleNetworks.length > 1 ? 2.8 : 0);
    const totalZ = Math.max(0, visibleNetworks.length - 1) * spreadZ;
    const z = -totalZ / 2 + idx * spreadZ + 2.0;
    const y = 1.05;
    const rotationY = 0.42;
    const localSocketX = SWITCH_WIDTH / 2 + 0.05;
    const portAnchor: Vec3 = [
      leftWingX + localSocketX * Math.cos(rotationY),
      y + 0.08,
      z - localSocketX * Math.sin(rotationY),
    ];
    const connectedContainerIds = net.connectedContainerIds.filter((cid) =>
      visibleContainerIds.has(cid),
    );
    return {
      id: `network:${net.id}`,
      network: net,
      position: [leftWingX, y, z],
      rotationY,
      portAnchor,
      connectedContainerIds,
    };
  });

  // Position Volume / NAS Storage Arrays on the RIGHT wing, slightly angled inward toward racks
  const rightWingX = maxRowWidth / 2 + 4.6;
  const volumeDevices: VolumeDeviceLayout[] = visibleVolumes.map((vol, idx) => {
    const spreadZ = Math.max(2.7, visibleVolumes.length > 1 ? 2.7 : 0);
    const totalZ = Math.max(0, visibleVolumes.length - 1) * spreadZ;
    const z = -totalZ / 2 + idx * spreadZ + 1.6;
    const y = NAS_HEIGHT / 2;
    const rotationY = -0.42;
    const localSocketX = -(NAS_WIDTH / 2 + 0.05);
    const localSocketZ = -0.1;
    const portAnchor: Vec3 = [
      rightWingX + localSocketX * Math.cos(rotationY) + localSocketZ * Math.sin(rotationY),
      y + 0.25,
      z - localSocketX * Math.sin(rotationY) + localSocketZ * Math.cos(rotationY),
    ];
    const connectedContainerIds = Array.from(serverByContainerId.values())
      .filter((s) => s.volumeNames.includes(vol.name))
      .map((s) => s.container.id);
    return {
      id: `volume:${vol.name}`,
      volume: vol,
      position: [rightWingX, y, z],
      rotationY,
      portAnchor,
      connectedContainerIds,
    };
  });

  // Build sweeping catenary-like cubic bezier patch cables
  const cables: CableConnection[] = [];
  const netDeviceByName = new Map(networkDevices.map((d) => [d.network.name, d]));
  const volDeviceByName = new Map(volumeDevices.map((d) => [d.volume.name, d]));

  for (const server of serverByContainerId.values()) {
    server.container.networks.forEach((netName, nIdx) => {
      const dev = netDeviceByName.get(netName);
      if (!dev) return;
      const from: Vec3 = [
        server.nicAnchor[0],
        server.nicAnchor[1] + (nIdx - 0.5) * 0.08,
        server.nicAnchor[2] + nIdx * 0.07,
      ];
      const to: Vec3 = [
        dev.portAnchor[0],
        dev.portAnchor[1] + ((server.slotIndex % 3) - 1) * 0.06,
        dev.portAnchor[2] + ((server.slotIndex % 4) - 1.5) * 0.16,
      ];
      const sag = 0.55 + Math.min(1.6, Math.abs(from[0] - to[0]) * 0.08);
      const midX1 = from[0] - Math.min(1.8, Math.abs(from[0] - to[0]) * 0.28);
      const midX2 = to[0] + Math.min(1.8, Math.abs(from[0] - to[0]) * 0.28);
      const lowY = Math.max(0.25, Math.min(from[1], to[1]) - sag);

      cables.push({
        id: `wire:net:${server.container.id}:${dev.network.id}`,
        kind: 'network',
        from,
        to,
        control1: [midX1, lowY, from[2] + 0.9],
        control2: [midX2, lowY, to[2] + 0.45],
        color: dev.network.internal ? '#a78bfa' : '#22d3ee',
        containerId: server.container.id,
        deviceId: dev.id,
        label: `${server.container.name} ↔ ${dev.network.name}`,
      });
    });

    server.volumeNames.forEach((volName, vIdx) => {
      const dev = volDeviceByName.get(volName);
      if (!dev) return;
      const from: Vec3 = [
        server.storageAnchor[0],
        server.storageAnchor[1] + (vIdx - 0.5) * 0.08,
        server.storageAnchor[2] + vIdx * 0.07,
      ];
      const to: Vec3 = [
        dev.portAnchor[0],
        dev.portAnchor[1] + ((server.slotIndex % 3) - 1) * 0.08,
        dev.portAnchor[2] + ((server.slotIndex % 3) - 1) * 0.14,
      ];
      const sag = 0.45 + Math.min(1.5, Math.abs(from[0] - to[0]) * 0.08);
      const midX1 = from[0] + Math.min(1.8, Math.abs(from[0] - to[0]) * 0.28);
      const midX2 = to[0] - Math.min(1.8, Math.abs(from[0] - to[0]) * 0.28);
      const lowY = Math.max(0.25, Math.min(from[1], to[1]) - sag);

      cables.push({
        id: `wire:vol:${server.container.id}:${dev.volume.name}`,
        kind: 'volume',
        from,
        to,
        control1: [midX1, lowY, from[2] + 0.85],
        control2: [midX2, lowY, to[2] + 0.45],
        color: '#facc15',
        containerId: server.container.id,
        deviceId: dev.id,
        label: `${server.container.name} ↔ ${dev.volume.name}`,
      });
    });
  }

  const totalSpanX = rightWingX - leftWingX + 4;
  const recommendedCameraDistance = Math.max(15, Math.min(38, totalSpanX * 0.85 + maxRackHeight * 0.6));

  return {
    racks,
    networkDevices,
    volumeDevices,
    cables,
    boundsCenter: [0, maxRackHeight * 0.42, 0.2],
    recommendedCameraDistance,
  };
}
