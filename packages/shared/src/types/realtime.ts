import type {
  ContainerLogLine,
  ContainerStats,
  ContainerSummary,
  DockerEventItem,
  HostMetrics,
  OverviewSummary,
} from './docker.js';

export interface RealtimeStatsPayload {
  hostId: string;
  timestamp: string;
  containers: Record<string, ContainerStats>;
}

export interface RealtimeContainersPayload {
  hostId: string;
  timestamp: string;
  containers: ContainerSummary[];
}

export interface RealtimeLogPayload {
  hostId: string;
  containerId: string;
  line: ContainerLogLine;
}

export interface RealtimeConnectionStatus {
  connected: boolean;
  dockerConnected: boolean;
  adapter: 'dockerode' | 'mock';
  readOnly: boolean;
  timestamp: string;
  message?: string;
}

export interface ServerToClientEvents {
  'connection:status': (payload: RealtimeConnectionStatus) => void;
  'overview:update': (payload: OverviewSummary) => void;
  'containers:update': (payload: RealtimeContainersPayload) => void;
  'stats:update': (payload: RealtimeStatsPayload) => void;
  'host:metrics': (payload: HostMetrics) => void;
  'docker:event': (payload: DockerEventItem) => void;
  'container:log': (payload: RealtimeLogPayload) => void;
}

export interface ClientToServerEvents {
  'subscribe:host': (hostId: string) => void;
  'subscribe:container': (containerId: string) => void;
  'unsubscribe:container': (containerId: string) => void;
  'subscribe:logs': (payload: { containerId: string; tail?: number }) => void;
  'unsubscribe:logs': (containerId: string) => void;
}
