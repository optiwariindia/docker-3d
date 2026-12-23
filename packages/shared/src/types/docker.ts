export type ContainerState =
  | 'created'
  | 'running'
  | 'paused'
  | 'restarting'
  | 'removing'
  | 'exited'
  | 'dead'
  | 'unknown';

export type ContainerHealthStatus = 'healthy' | 'unhealthy' | 'starting' | 'none';

export type ContainerAction = 'start' | 'stop' | 'restart' | 'pause' | 'unpause';

export interface ContainerPortBinding {
  ip?: string;
  privatePort: number;
  publicPort?: number;
  protocol: 'tcp' | 'udp' | 'sctp';
}

export interface ContainerMount {
  type: 'bind' | 'volume' | 'tmpfs' | 'npipe' | 'cluster' | 'unknown';
  name?: string;
  source: string;
  destination: string;
  mode: string;
  rw: boolean;
}

export interface ContainerNetworkAttachment {
  networkId: string;
  networkName: string;
  ipAddress: string;
  gateway: string;
  macAddress: string;
  aliases: string[];
}

export interface ContainerRestartPolicy {
  name: string;
  maximumRetryCount: number;
}

export interface ContainerEnvVar {
  key: string;
  value: string;
  masked: boolean;
}

export interface ContainerStats {
  containerId: string;
  timestamp: string;
  cpuPercent: number;
  memoryUsageBytes: number;
  memoryLimitBytes: number;
  memoryPercent: number;
  networkRxBytes: number;
  networkTxBytes: number;
  blockReadBytes: number;
  blockWriteBytes: number;
  pids: number;
}

export interface ContainerStatsPoint {
  timestamp: string;
  cpuPercent: number;
  memoryUsageBytes: number;
  memoryPercent: number;
  networkRxBytes: number;
  networkTxBytes: number;
  blockReadBytes: number;
  blockWriteBytes: number;
}

export interface ContainerSummary {
  id: string;
  shortId: string;
  name: string;
  image: string;
  imageTag: string;
  imageId: string;
  command: string;
  createdAt: string;
  startedAt: string | null;
  uptimeSeconds: number | null;
  state: ContainerState;
  statusText: string;
  health: ContainerHealthStatus;
  stackName: string | null;
  composeService: string | null;
  networks: string[];
  networkAttachments: ContainerNetworkAttachment[];
  mounts: ContainerMount[];
  ports: ContainerPortBinding[];
  labels: Record<string, string>;
  stats: ContainerStats | null;
}

export interface ContainerDetail extends ContainerSummary {
  restartCount: number;
  restartPolicy: ContainerRestartPolicy;
  env: ContainerEnvVar[];
  platform: string;
  hostname: string;
  workingDir: string;
  entrypoint: string[];
  cmd: string[];
  privileged: boolean;
  tty: boolean;
}

export interface ContainerLogLine {
  id: string;
  timestamp: string | null;
  stream: 'stdout' | 'stderr' | 'system';
  message: string;
}

export interface StackSummary {
  name: string;
  containerCount: number;
  runningCount: number;
  stoppedCount: number;
  pausedCount: number;
  unhealthyCount: number;
  networks: string[];
  volumes: string[];
  cpuPercent: number;
  memoryUsageBytes: number;
  memoryLimitBytes: number;
  workingDir?: string;
  configFiles?: string;
}

export interface StackDetail extends StackSummary {
  containers: ContainerSummary[];
  networkDetails: NetworkSummary[];
  volumeDetails: VolumeSummary[];
}

export interface NetworkIpamConfig {
  subnet?: string;
  gateway?: string;
  ipRange?: string;
}

export interface NetworkContainerEndpoint {
  containerId: string;
  shortId: string;
  containerName: string;
  ipv4Address: string;
  ipv6Address: string;
  macAddress: string;
  state: ContainerState;
  stackName: string | null;
}

export interface NetworkSummary {
  id: string;
  shortId: string;
  name: string;
  driver: string;
  scope: string;
  internal: boolean;
  attachable: boolean;
  ingress: boolean;
  enableIPv6: boolean;
  subnet: string | null;
  gateway: string | null;
  ipamDriver: string;
  ipamConfigs: NetworkIpamConfig[];
  connectedContainersCount: number;
  connectedContainerIds: string[];
  labels: Record<string, string>;
  createdAt: string | null;
}

export interface NetworkDetail extends NetworkSummary {
  containers: NetworkContainerEndpoint[];
  options: Record<string, string>;
}

export interface VolumeContainerMount {
  containerId: string;
  shortId: string;
  containerName: string;
  state: ContainerState;
  destination: string;
  rw: boolean;
  mode: string;
}

export interface VolumeSummary {
  name: string;
  driver: string;
  mountpoint: string;
  scope: string;
  createdAt: string | null;
  labels: Record<string, string>;
  associatedContainersCount: number;
  associatedContainerNames: string[];
  usageBytes: number | null;
  refCount: number | null;
}

export interface VolumeDetail extends VolumeSummary {
  options: Record<string, string>;
  status: Record<string, unknown>;
  containers: VolumeContainerMount[];
  usageNote: string;
}

export interface ImageSummary {
  id: string;
  shortId: string;
  repoTags: string[];
  repoDigests: string[];
  sizeBytes: number;
  virtualSizeBytes: number;
  createdAt: string;
  containersUsing: number;
  labels: Record<string, string>;
}

export interface HostNetworkInterface {
  name: string;
  ipv4: string[];
  ipv6: string[];
  mac: string;
  internal: boolean;
}

export interface HostMetrics {
  hostId: string;
  hostname: string;
  timestamp: string;
  cpuUsagePercent: number;
  cpuCores: number;
  loadAverage: [number, number, number];
  memoryTotalBytes: number;
  memoryUsedBytes: number;
  memoryAvailableBytes: number;
  memoryUsagePercent: number;
  diskTotalBytes: number;
  diskUsedBytes: number;
  diskAvailableBytes: number;
  diskUsagePercent: number;
  diskMountPath: string;
  uptimeSeconds: number;
  networkInterfaces: HostNetworkInterface[];
  dockerVersion: string;
  dockerApiVersion: string;
  kernelVersion: string;
  operatingSystem: string;
  architecture: string;
  metricsSourceNote: string;
}

export interface HostInfo {
  id: string;
  name: string;
  mode: 'socket' | 'proxy' | 'tcp-tls' | 'mock';
  endpoint: string;
  readOnly: boolean;
  connected: boolean;
  dockerVersion: string;
  apiVersion: string;
  os: string;
  architecture: string;
  totalContainers: number;
  runningContainers: number;
  stoppedContainers: number;
  imagesCount: number;
  lastCheckedAt: string;
  error?: string;
}

export interface DockerEventItem {
  id: string;
  timestamp: string;
  type: 'container' | 'network' | 'volume' | 'image' | 'daemon' | 'other';
  action: string;
  actorId: string;
  actorName: string;
  attributes: Record<string, string>;
}

export type TopologyNodeKind = 'host' | 'stack' | 'container' | 'network' | 'volume';

export interface TopologyNode {
  id: string;
  kind: TopologyNodeKind;
  label: string;
  subtitle?: string;
  status?: string;
  health?: ContainerHealthStatus;
  stackName?: string | null;
  resourceId: string;
  cpuPercent?: number;
  memoryUsageBytes?: number;
  memoryPercent?: number;
  containerCount?: number;
}

export interface TopologyEdge {
  id: string;
  source: string;
  target: string;
  kind: 'stack-membership' | 'network-link' | 'volume-mount' | 'host-link';
  label?: string;
}

export interface InfrastructureGraph {
  hostId: string;
  generatedAt: string;
  nodes: TopologyNode[];
  edges: TopologyEdge[];
}

export interface OverviewSummary {
  host: HostInfo;
  hostMetrics: HostMetrics;
  counts: {
    totalStacks: number;
    totalContainers: number;
    runningContainers: number;
    stoppedContainers: number;
    pausedContainers: number;
    unhealthyContainers: number;
    unassignedContainers: number;
    totalNetworks: number;
    totalVolumes: number;
    totalImages: number;
  };
  stacks: StackSummary[];
  unassignedContainers: ContainerSummary[];
  graph: InfrastructureGraph;
}
