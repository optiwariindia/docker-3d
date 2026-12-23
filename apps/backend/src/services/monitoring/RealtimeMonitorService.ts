import type {
  ClientToServerEvents,
  ContainerStats,
  DockerEventItem,
  HostMetrics,
  OverviewSummary,
  RealtimeConnectionStatus,
  RealtimeContainersPayload,
  RealtimeLogPayload,
  RealtimeStatsPayload,
  ServerToClientEvents,
} from '@docker-universe/shared';
import type { Server as SocketIOServer } from 'socket.io';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { dockerAdapter, dockerDiscoveryService } from '../docker/index.js';
import { metricsPersistenceService } from './MetricsPersistenceService.js';

const MAX_EVENT_BUFFER = 250;

export interface SseClient {
  id: string;
  send: (event: string, data: unknown) => void;
}

interface LogStreamEntry {
  sockets: Set<string>;
  sseListeners: Map<string, (payload: RealtimeLogPayload) => void>;
  cleanup: () => void;
}

export class RealtimeMonitorService {
  private io: SocketIOServer<ClientToServerEvents, ServerToClientEvents> | null = null;
  private sseClients = new Map<string, SseClient>();
  private statsTimer: NodeJS.Timeout | null = null;
  private containersTimer: NodeJS.Timeout | null = null;
  private topologyTimer: NodeJS.Timeout | null = null;
  private flushTimer: NodeJS.Timeout | null = null;
  private unsubscribeDockerEvents: (() => void) | null = null;

  private isPollingStats = false;
  private isPollingContainers = false;
  private isPollingTopology = false;

  private recentEvents: DockerEventItem[] = [];
  private logStreamSubscribers = new Map<string, LogStreamEntry>();

  private lastConnectionStatus: RealtimeConnectionStatus | null = null;
  private lastStatsPayload: RealtimeStatsPayload | null = null;
  private lastHostMetrics: HostMetrics | null = null;
  private lastOverview: OverviewSummary | null = null;
  private lastContainersPayload: RealtimeContainersPayload | null = null;

  attachSocketServer(io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>): void {
    this.io = io;
  }

  private emitRealtime<K extends keyof ServerToClientEvents>(
    event: K,
    payload: Parameters<ServerToClientEvents[K]>[0],
  ): void {
    // Emit to Socket.IO if attached
    if (this.io) {
      (this.io.emit as (ev: string, data: unknown) => boolean)(event, payload);
    }
    // Emit to all connected SSE clients
    for (const client of this.sseClients.values()) {
      try {
        client.send(event, payload);
      } catch (err) {
        logger.debug({ err, clientId: client.id, event }, 'Failed writing SSE event');
      }
    }
  }

  registerSseClient(client: SseClient): () => void {
    this.sseClients.set(client.id, client);

    // Push immediate snapshot so newly connected clients don't wait for the next interval
    if (this.lastConnectionStatus) {
      client.send('connection:status', this.lastConnectionStatus);
    } else {
      void dockerAdapter.ping().then((dockerConnected) => {
        if (!this.sseClients.has(client.id)) return;
        const status: RealtimeConnectionStatus = {
          connected: true,
          dockerConnected,
          adapter: dockerAdapter.mode,
          readOnly: dockerAdapter.readOnly,
          timestamp: new Date().toISOString(),
        };
        this.lastConnectionStatus = status;
        client.send('connection:status', status);
      });
    }

    if (this.lastStatsPayload) {
      client.send('stats:update', this.lastStatsPayload);
    }
    if (this.lastHostMetrics) {
      client.send('host:metrics', this.lastHostMetrics);
    }
    if (this.lastOverview) {
      client.send('overview:update', this.lastOverview);
    }
    if (this.lastContainersPayload) {
      client.send('containers:update', this.lastContainersPayload);
    }

    return () => {
      this.sseClients.delete(client.id);
    };
  }

  getRecentEvents(limit = 100, type = 'all'): DockerEventItem[] {
    const filtered =
      type === 'all'
        ? this.recentEvents
        : this.recentEvents.filter((evt) => evt.type === type);
    return filtered.slice(0, limit);
  }

  async start(): Promise<void> {
    logger.info(
      {
        statsIntervalMs: env.POLL_STATS_INTERVAL_MS,
        containersIntervalMs: env.POLL_CONTAINERS_INTERVAL_MS,
        topologyIntervalMs: env.POLL_TOPOLOGY_INTERVAL_MS,
      },
      'Starting RealtimeMonitorService',
    );

    this.statsTimer = setInterval(() => {
      void this.pollStatsAndHost();
    }, env.POLL_STATS_INTERVAL_MS);

    this.containersTimer = setInterval(() => {
      void this.pollContainers();
    }, env.POLL_CONTAINERS_INTERVAL_MS);

    this.topologyTimer = setInterval(() => {
      void this.pollOverview();
    }, env.POLL_TOPOLOGY_INTERVAL_MS);

    this.flushTimer = setInterval(() => {
      void metricsPersistenceService.flushAggregatedBuckets();
    }, env.METRICS_AGGREGATION_INTERVAL_MS);

    await this.subscribeToDockerEvents();
    void this.pollStatsAndHost();
    void this.pollOverview();
  }

  async stop(): Promise<void> {
    if (this.statsTimer) clearInterval(this.statsTimer);
    if (this.containersTimer) clearInterval(this.containersTimer);
    if (this.topologyTimer) clearInterval(this.topologyTimer);
    if (this.flushTimer) clearInterval(this.flushTimer);
    this.statsTimer = null;
    this.containersTimer = null;
    this.topologyTimer = null;
    this.flushTimer = null;

    if (this.unsubscribeDockerEvents) {
      this.unsubscribeDockerEvents();
      this.unsubscribeDockerEvents = null;
    }

    for (const [containerId, sub] of this.logStreamSubscribers.entries()) {
      sub.cleanup();
      this.logStreamSubscribers.delete(containerId);
    }

    this.sseClients.clear();
    await metricsPersistenceService.flushAggregatedBuckets();
    logger.info('Stopped RealtimeMonitorService');
  }

  private async subscribeToDockerEvents(): Promise<void> {
    try {
      this.unsubscribeDockerEvents = await dockerAdapter.subscribeEvents(
        (event) => {
          this.recentEvents.unshift(event);
          if (this.recentEvents.length > MAX_EVENT_BUFFER) {
            this.recentEvents.pop();
          }

          this.emitRealtime('docker:event', event);

          if (event.type === 'container') {
            void this.pollContainers();
            void this.pollOverview();
          } else if (event.type === 'network' || event.type === 'volume' || event.type === 'image') {
            void this.pollOverview();
          }
        },
        (err) => {
          logger.warn({ err }, 'Docker events stream error; continuing with periodic refresh');
        },
      );
    } catch (err) {
      logger.warn({ err }, 'Could not attach Docker events listener');
    }
  }

  private async pollStatsAndHost(): Promise<void> {
    if (this.isPollingStats) return;
    this.isPollingStats = true;
    try {
      const [containers, hostMetrics] = await Promise.all([
        dockerAdapter.listContainers(true),
        dockerAdapter.getHostMetrics(),
      ]);

      const statsMap: Record<string, ContainerStats> = {};
      for (const c of containers) {
        if (c.stats) {
          statsMap[c.id] = c.stats;
          metricsPersistenceService.recordContainerSample(dockerAdapter.hostId, c.stats);
        }
      }

      metricsPersistenceService.recordHostSample(hostMetrics);

      const statsPayload: RealtimeStatsPayload = {
        hostId: dockerAdapter.hostId,
        timestamp: new Date().toISOString(),
        containers: statsMap,
      };
      this.lastStatsPayload = statsPayload;
      this.lastHostMetrics = hostMetrics;

      this.emitRealtime('stats:update', statsPayload);
      this.emitRealtime('host:metrics', hostMetrics);
    } catch (err) {
      logger.debug({ err }, 'Stats collection cycle failed');
    } finally {
      this.isPollingStats = false;
    }
  }

  async pollContainers(): Promise<void> {
    if (this.isPollingContainers) return;
    this.isPollingContainers = true;
    try {
      const containers = await dockerAdapter.listContainers(true);
      const payload: RealtimeContainersPayload = {
        hostId: dockerAdapter.hostId,
        timestamp: new Date().toISOString(),
        containers,
      };
      this.lastContainersPayload = payload;
      this.emitRealtime('containers:update', payload);
    } catch (err) {
      logger.debug({ err }, 'Containers collection cycle failed');
    } finally {
      this.isPollingContainers = false;
    }
  }

  async pollOverview(): Promise<void> {
    if (this.isPollingTopology) return;
    this.isPollingTopology = true;
    try {
      const overview = await dockerDiscoveryService.getOverview();
      const status: RealtimeConnectionStatus = {
        connected: true,
        dockerConnected: overview.host.connected,
        adapter: dockerAdapter.mode,
        readOnly: dockerAdapter.readOnly,
        timestamp: new Date().toISOString(),
      };
      this.lastOverview = overview;
      this.lastConnectionStatus = status;

      this.emitRealtime('overview:update', overview);
      this.emitRealtime('connection:status', status);
    } catch (err) {
      logger.debug({ err }, 'Overview collection cycle failed');
      const status: RealtimeConnectionStatus = {
        connected: true,
        dockerConnected: false,
        adapter: dockerAdapter.mode,
        readOnly: dockerAdapter.readOnly,
        timestamp: new Date().toISOString(),
        message: err instanceof Error ? err.message : 'Docker Engine unreachable',
      };
      this.lastConnectionStatus = status;
      this.emitRealtime('connection:status', status);
    } finally {
      this.isPollingTopology = false;
    }
  }

  private async ensureLogStream(containerId: string, tail: number): Promise<LogStreamEntry | null> {
    const existing = this.logStreamSubscribers.get(containerId);
    if (existing) return existing;

    const entry: LogStreamEntry = {
      sockets: new Set<string>(),
      sseListeners: new Map<string, (payload: RealtimeLogPayload) => void>(),
      cleanup: () => undefined,
    };

    try {
      const cleanup = await dockerAdapter.streamContainerLogs(
        containerId,
        tail,
        (line) => {
          const payload: RealtimeLogPayload = {
            hostId: dockerAdapter.hostId,
            containerId,
            line,
          };
          this.io?.to(`logs:${containerId}`).emit('container:log', payload);
          for (const listener of entry.sseListeners.values()) {
            listener(payload);
          }
        },
        (err) => {
          logger.warn({ err, containerId }, 'Container log stream error');
        },
      );

      entry.cleanup = cleanup;
      this.logStreamSubscribers.set(containerId, entry);
      return entry;
    } catch (err) {
      logger.warn({ err, containerId }, 'Failed to open container log stream');
      return null;
    }
  }

  private cleanupLogStreamIfEmpty(containerId: string): void {
    const entry = this.logStreamSubscribers.get(containerId);
    if (!entry) return;
    if (entry.sockets.size === 0 && entry.sseListeners.size === 0) {
      entry.cleanup();
      this.logStreamSubscribers.delete(containerId);
    }
  }

  async subscribeSocketLogs(socketId: string, containerId: string, tail = 100): Promise<void> {
    const entry = await this.ensureLogStream(containerId, tail);
    entry?.sockets.add(socketId);
  }

  unsubscribeSocketLogs(socketId: string, containerId?: string): void {
    const keys = containerId ? [containerId] : Array.from(this.logStreamSubscribers.keys());
    for (const key of keys) {
      const entry = this.logStreamSubscribers.get(key);
      if (!entry) continue;
      entry.sockets.delete(socketId);
      this.cleanupLogStreamIfEmpty(key);
    }
  }

  async subscribeSseLogs(
    subscriberId: string,
    containerId: string,
    tail: number,
    onLine: (payload: RealtimeLogPayload) => void,
  ): Promise<() => void> {
    const entry = await this.ensureLogStream(containerId, tail);
    if (!entry) return () => undefined;

    entry.sseListeners.set(subscriberId, onLine);
    return () => {
      const current = this.logStreamSubscribers.get(containerId);
      if (!current) return;
      current.sseListeners.delete(subscriberId);
      this.cleanupLogStreamIfEmpty(containerId);
    };
  }
}

export const realtimeMonitorService = new RealtimeMonitorService();
