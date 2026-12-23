import type {
  ContainerAction,
  ContainerDetail,
  ContainerLogLine,
  ContainerStats,
  ContainerSummary,
  DockerEventItem,
  HostInfo,
  HostMetrics,
  ImageSummary,
  NetworkDetail,
  NetworkSummary,
  VolumeDetail,
  VolumeSummary,
} from '@docker-universe/shared';

export interface LogQueryOptions {
  tail?: number;
  since?: number;
  search?: string;
  stream?: 'all' | 'stdout' | 'stderr';
}

export interface DockerAdapter {
  readonly mode: 'dockerode' | 'mock';
  readonly hostId: string;
  readonly readOnly: boolean;

  ping(): Promise<boolean>;
  getHostInfo(): Promise<HostInfo>;
  getHostMetrics(): Promise<HostMetrics>;

  listContainers(includeStats?: boolean): Promise<ContainerSummary[]>;
  inspectContainer(id: string): Promise<ContainerDetail>;
  getContainerStats(id: string): Promise<ContainerStats>;
  getContainerLogs(id: string, options?: LogQueryOptions): Promise<ContainerLogLine[]>;
  streamContainerLogs(
    id: string,
    tail: number,
    onLine: (line: ContainerLogLine) => void,
    onError: (err: Error) => void,
  ): Promise<() => void>;

  performContainerAction(id: string, action: ContainerAction, timeoutSeconds?: number): Promise<void>;

  listNetworks(): Promise<NetworkSummary[]>;
  inspectNetwork(id: string): Promise<NetworkDetail>;

  listVolumes(): Promise<VolumeSummary[]>;
  inspectVolume(name: string): Promise<VolumeDetail>;

  listImages(): Promise<ImageSummary[]>;

  subscribeEvents(
    onEvent: (event: DockerEventItem) => void,
    onError: (err: Error) => void,
  ): Promise<() => void>;
}
