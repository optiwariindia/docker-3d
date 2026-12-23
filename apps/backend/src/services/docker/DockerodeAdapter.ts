import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import Docker from 'dockerode';
import type {
  ContainerAction,
  ContainerDetail,
  ContainerHealthStatus,
  ContainerLogLine,
  ContainerMount,
  ContainerNetworkAttachment,
  ContainerPortBinding,
  ContainerState,
  ContainerStats,
  ContainerSummary,
  DockerEventItem,
  HostInfo,
  HostMetrics,
  ImageSummary,
  NetworkContainerEndpoint,
  NetworkDetail,
  NetworkIpamConfig,
  NetworkSummary,
  VolumeContainerMount,
  VolumeDetail,
  VolumeSummary,
} from '@docker-universe/shared';
import { sanitizeEnvList } from '@docker-universe/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { runWithConcurrency } from '../../utils/concurrency.js';
import {
  computeUptimeSeconds,
  extractHealthFromStatusText,
  normalizeContainerState,
  normalizeContainerStats,
  splitImageTag,
  type RawDockerStats,
} from '../../utils/dockerStats.js';
import {
  DockerUnavailableError,
  NotFoundError,
  ReadOnlyDockerProxyError,
} from '../../utils/errors.js';
import { collectHostMetrics } from '../../utils/hostMetrics.js';
import type { DockerAdapter, LogQueryOptions } from './DockerAdapter.js';

function buildDockerodeClient(): { client: Docker; endpoint: string; connMode: 'socket' | 'proxy' | 'tcp-tls' } {
  if (env.DOCKER_HOST && env.DOCKER_HOST.trim().length > 0) {
    const rawHost = env.DOCKER_HOST.trim();
    const normalized = rawHost.replace(/^tcp:\/\//, 'http://');
    const url = new URL(normalized.includes('://') ? normalized : `http://${normalized}`);
    const port = url.port ? Number(url.port) : env.DOCKER_TLS_VERIFY === '1' ? 2376 : 2375;

    if (env.DOCKER_TLS_VERIFY === '1' && env.DOCKER_CERT_PATH) {
      return {
        client: new Docker({
          host: url.hostname,
          port,
          protocol: 'https',
          ca: fs.readFileSync(path.join(env.DOCKER_CERT_PATH, 'ca.pem')),
          cert: fs.readFileSync(path.join(env.DOCKER_CERT_PATH, 'cert.pem')),
          key: fs.readFileSync(path.join(env.DOCKER_CERT_PATH, 'key.pem')),
        }),
        endpoint: rawHost,
        connMode: 'tcp-tls',
      };
    }

    return {
      client: new Docker({
        host: url.hostname,
        port,
        protocol: url.protocol === 'https:' ? 'https' : 'http',
      }),
      endpoint: rawHost,
      connMode: 'proxy',
    };
  }

  return {
    client: new Docker({ socketPath: env.DOCKER_SOCKET_PATH }),
    endpoint: env.DOCKER_SOCKET_PATH,
    connMode: 'socket',
  };
}

function parseDockerTimestampedLine(
  rawLine: string,
  stream: 'stdout' | 'stderr',
  index: number,
): ContainerLogLine | null {
  const cleaned = rawLine.replace(/\r$/, '');
  if (!cleaned) return null;

  const tsMatch = cleaned.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\s+(.*)$/);
  if (tsMatch) {
    return {
      id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: tsMatch[1] ?? null,
      stream,
      message: tsMatch[2] ?? '',
    };
  }

  return {
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: null,
    stream,
    message: cleaned,
  };
}

function demuxDockerBuffer(buffer: Buffer, tty: boolean): ContainerLogLine[] {
  const lines: ContainerLogLine[] = [];
  if (tty) {
    const text = buffer.toString('utf8');
    text.split('\n').forEach((line, idx) => {
      const parsed = parseDockerTimestampedLine(line, 'stdout', idx);
      if (parsed) lines.push(parsed);
    });
    return lines;
  }

  let offset = 0;
  let lineIndex = 0;
  while (offset + 8 <= buffer.length) {
    const streamType = buffer[offset];
    const payloadLength = buffer.readUInt32BE(offset + 4);
    offset += 8;
    if (offset + payloadLength > buffer.length) break;

    const payload = buffer.subarray(offset, offset + payloadLength).toString('utf8');
    offset += payloadLength;

    const stream: 'stdout' | 'stderr' = streamType === 2 ? 'stderr' : 'stdout';
    for (const part of payload.split('\n')) {
      const parsed = parseDockerTimestampedLine(part, stream, lineIndex);
      if (parsed) {
        lines.push(parsed);
        lineIndex += 1;
      }
    }
  }

  if (lines.length === 0 && buffer.length > 0) {
    buffer
      .toString('utf8')
      .split('\n')
      .forEach((part, idx) => {
        const parsed = parseDockerTimestampedLine(part, 'stdout', idx);
        if (parsed) lines.push(parsed);
      });
  }

  return lines;
}

function normalizeError(err: unknown, resource = 'Docker resource', id?: string): never {
  const anyErr = err as { statusCode?: number; code?: string; message?: string };
  if (anyErr?.statusCode === 404) {
    throw new NotFoundError(resource, id);
  }
  if (anyErr?.statusCode === 403 || anyErr?.statusCode === 405) {
    throw new ReadOnlyDockerProxyError(anyErr.message ?? 'mutation');
  }
  if (
    anyErr?.code === 'ENOENT' ||
    anyErr?.code === 'ECONNREFUSED' ||
    anyErr?.code === 'EACCES'
  ) {
    throw new DockerUnavailableError(
      `Cannot connect to Docker Engine (${anyErr.code}): ${anyErr.message ?? ''}`,
    );
  }
  throw err;
}

export class DockerodeAdapter implements DockerAdapter {
  public readonly mode = 'dockerode' as const;
  public readonly hostId = 'local-docker';
  public readonly readOnly: boolean;
  private readonly docker: Docker;
  private readonly endpoint: string;
  private readonly connMode: 'socket' | 'proxy' | 'tcp-tls';

  constructor() {
    const config = buildDockerodeClient();
    this.docker = config.client;
    this.endpoint = config.endpoint;
    this.connMode = config.connMode;
    this.readOnly = env.DOCKER_READ_ONLY;
  }

  async ping(): Promise<boolean> {
    try {
      await this.docker.ping();
      return true;
    } catch {
      return false;
    }
  }

  async getHostInfo(): Promise<HostInfo> {
    try {
      const [versionInfo, daemonInfo] = await Promise.all([
        this.docker.version(),
        this.docker.info(),
      ]);

      return {
        id: this.hostId,
        name: daemonInfo.Name || 'Local Docker Host',
        mode: this.connMode,
        endpoint: this.endpoint,
        readOnly: this.readOnly,
        connected: true,
        dockerVersion: versionInfo.Version || daemonInfo.ServerVersion || 'unknown',
        apiVersion: versionInfo.ApiVersion || 'unknown',
        os: daemonInfo.OperatingSystem || versionInfo.Os || 'linux',
        architecture: daemonInfo.Architecture || versionInfo.Arch || 'x86_64',
        totalContainers: daemonInfo.Containers ?? 0,
        runningContainers: daemonInfo.ContainersRunning ?? 0,
        stoppedContainers: daemonInfo.ContainersStopped ?? 0,
        imagesCount: daemonInfo.Images ?? 0,
        lastCheckedAt: new Date().toISOString(),
      };
    } catch (err) {
      logger.warn({ err }, 'Failed to fetch Docker host info');
      return {
        id: this.hostId,
        name: 'Local Docker Host',
        mode: this.connMode,
        endpoint: this.endpoint,
        readOnly: this.readOnly,
        connected: false,
        dockerVersion: 'unavailable',
        apiVersion: 'unavailable',
        os: 'unknown',
        architecture: 'unknown',
        totalContainers: 0,
        runningContainers: 0,
        stoppedContainers: 0,
        imagesCount: 0,
        lastCheckedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : 'Unable to reach Docker Engine',
      };
    }
  }

  async getHostMetrics(): Promise<HostMetrics> {
    let dockerVersion = 'unavailable';
    let dockerApiVersion = 'unavailable';
    let kernelVersion = '';
    let operatingSystem = '';
    let architecture = '';
    let hostname: string | undefined;

    try {
      const [ver, info] = await Promise.all([this.docker.version(), this.docker.info()]);
      dockerVersion = ver.Version || info.ServerVersion || 'unknown';
      dockerApiVersion = ver.ApiVersion || 'unknown';
      kernelVersion = info.KernelVersion || ver.KernelVersion || '';
      operatingSystem = info.OperatingSystem || ver.Os || '';
      architecture = info.Architecture || ver.Arch || '';
      hostname = info.Name;
    } catch (err) {
      logger.debug({ err }, 'Docker metadata unavailable while collecting host metrics');
    }

    return collectHostMetrics(this.hostId, {
      dockerVersion,
      dockerApiVersion,
      kernelVersion,
      operatingSystem,
      architecture,
      hostname,
    });
  }

  async listContainers(includeStats = true): Promise<ContainerSummary[]> {
    try {
      const rawContainers = await this.docker.listContainers({ all: true });
      const summaries: ContainerSummary[] = rawContainers.map((c) => {
        const cleanName = (c.Names?.[0] ?? c.Id.slice(0, 12)).replace(/^\//, '');
        const { image, tag } = splitImageTag(c.Image);
        const state = normalizeContainerState(c.State);
        const health = extractHealthFromStatusText(c.Status);
        const labels = c.Labels ?? {};
        const stackName = labels['com.docker.compose.project'] || null;
        const composeService = labels['com.docker.compose.service'] || null;

        const networkSettings = c.NetworkSettings?.Networks ?? {};
        const networkAttachments: ContainerNetworkAttachment[] = Object.entries(networkSettings).map(
          ([netName, netVal]) => ({
            networkId: netVal.NetworkID || '',
            networkName: netName,
            ipAddress: netVal.IPAddress || '',
            gateway: netVal.Gateway || '',
            macAddress: netVal.MacAddress || '',
            aliases: [],
          }),
        );

        const mounts: ContainerMount[] = (c.Mounts ?? []).map((m) => ({
          type: (m.Type as ContainerMount['type']) || 'unknown',
          name: m.Name,
          source: m.Source || '',
          destination: m.Destination || '',
          mode: m.Mode || '',
          rw: Boolean(m.RW),
        }));

        const ports: ContainerPortBinding[] = (c.Ports ?? []).map((p) => ({
          ip: p.IP,
          privatePort: p.PrivatePort,
          publicPort: p.PublicPort,
          protocol: (p.Type as ContainerPortBinding['protocol']) || 'tcp',
        }));

        return {
          id: c.Id,
          shortId: c.Id.slice(0, 12),
          name: cleanName,
          image,
          imageTag: tag,
          imageId: c.ImageID,
          command: c.Command,
          createdAt: new Date(c.Created * 1000).toISOString(),
          startedAt: null,
          uptimeSeconds: null,
          state,
          statusText: c.Status,
          health,
          stackName,
          composeService,
          networks: networkAttachments.map((n) => n.networkName),
          networkAttachments,
          mounts,
          ports,
          labels,
          stats: null,
        };
      });

      if (includeStats) {
        const running = summaries.filter((c) => c.state === 'running');
        await runWithConcurrency(running, 5, async (container) => {
          try {
            container.stats = await this.getContainerStats(container.id);
          } catch {
            container.stats = null;
          }
        });
      }

      return summaries;
    } catch (err) {
      return normalizeError(err, 'Containers');
    }
  }

  async inspectContainer(id: string): Promise<ContainerDetail> {
    try {
      const container = this.docker.getContainer(id);
      const info = await container.inspect();
      const rawState = normalizeContainerState(info.State?.Status);
      const healthRaw = info.State?.Health?.Status?.toLowerCase();
      let health: ContainerHealthStatus = 'none';
      if (healthRaw === 'healthy' || healthRaw === 'unhealthy' || healthRaw === 'starting') {
        health = healthRaw;
      }

      const { image, tag } = splitImageTag(info.Config?.Image || '');
      const labels = info.Config?.Labels ?? {};
      const stackName = labels['com.docker.compose.project'] || null;
      const composeService = labels['com.docker.compose.service'] || null;
      const startedAt =
        info.State?.StartedAt && !info.State.StartedAt.startsWith('0001-01-01')
          ? info.State.StartedAt
          : null;

      const netMap = info.NetworkSettings?.Networks ?? {};
      const networkAttachments: ContainerNetworkAttachment[] = Object.entries(netMap).map(
        ([netName, netVal]) => ({
          networkId: netVal.NetworkID || '',
          networkName: netName,
          ipAddress: netVal.IPAddress || '',
          gateway: netVal.Gateway || '',
          macAddress: netVal.MacAddress || '',
          aliases: netVal.Aliases ?? [],
        }),
      );

      const mounts: ContainerMount[] = (info.Mounts ?? []).map((m) => ({
        type: (m.Type as ContainerMount['type']) || 'unknown',
        name: m.Name,
        source: m.Source || '',
        destination: m.Destination || '',
        mode: m.Mode || '',
        rw: Boolean(m.RW),
      }));

      const ports: ContainerPortBinding[] = [];
      const portBindings = info.NetworkSettings?.Ports ?? {};
      for (const [containerPortProto, bindings] of Object.entries(portBindings)) {
        const [portStr, protoStr] = containerPortProto.split('/');
        const privatePort = Number(portStr) || 0;
        const protocol = (protoStr as ContainerPortBinding['protocol']) || 'tcp';
        if (!bindings || bindings.length === 0) {
          ports.push({ privatePort, protocol });
        } else {
          for (const b of bindings) {
            ports.push({
              ip: b.HostIp || undefined,
              privatePort,
              publicPort: b.HostPort ? Number(b.HostPort) : undefined,
              protocol,
            });
          }
        }
      }

      let stats: ContainerStats | null = null;
      if (rawState === 'running') {
        try {
          stats = await this.getContainerStats(info.Id);
        } catch {
          stats = null;
        }
      }

      const cmdArr = Array.isArray(info.Config?.Cmd) ? info.Config.Cmd : [];
      const epArr = Array.isArray(info.Config?.Entrypoint)
        ? info.Config.Entrypoint
        : info.Config?.Entrypoint
          ? [info.Config.Entrypoint]
          : [];

      return {
        id: info.Id,
        shortId: info.Id.slice(0, 12),
        name: (info.Name || info.Id.slice(0, 12)).replace(/^\//, ''),
        image,
        imageTag: tag,
        imageId: info.Image,
        command: [...epArr, ...cmdArr].join(' '),
        createdAt: info.Created,
        startedAt,
        uptimeSeconds: computeUptimeSeconds(startedAt, rawState),
        state: rawState,
        statusText: info.State?.Status || 'unknown',
        health,
        stackName,
        composeService,
        networks: networkAttachments.map((n) => n.networkName),
        networkAttachments,
        mounts,
        ports,
        labels,
        stats,
        restartCount: info.RestartCount ?? 0,
        restartPolicy: {
          name: info.HostConfig?.RestartPolicy?.Name || 'no',
          maximumRetryCount: info.HostConfig?.RestartPolicy?.MaximumRetryCount ?? 0,
        },
        env: sanitizeEnvList(info.Config?.Env ?? []),
        platform: info.Platform || 'linux',
        hostname: info.Config?.Hostname || '',
        workingDir: info.Config?.WorkingDir || '',
        entrypoint: epArr,
        cmd: cmdArr,
        privileged: Boolean(info.HostConfig?.Privileged),
        tty: Boolean(info.Config?.Tty),
      };
    } catch (err) {
      return normalizeError(err, 'Container', id);
    }
  }

  async getContainerStats(id: string): Promise<ContainerStats> {
    try {
      const container = this.docker.getContainer(id);
      const raw = (await container.stats({ stream: false })) as unknown as RawDockerStats;
      return normalizeContainerStats(id, raw);
    } catch (err) {
      return normalizeError(err, 'Container stats', id);
    }
  }

  async getContainerLogs(id: string, options: LogQueryOptions = {}): Promise<ContainerLogLine[]> {
    try {
      const container = this.docker.getContainer(id);
      const inspect = await container.inspect();
      const tty = Boolean(inspect.Config?.Tty);

      const logBuffer = (await container.logs({
        stdout: options.stream !== 'stderr',
        stderr: options.stream !== 'stdout',
        timestamps: true,
        tail: options.tail ?? 200,
        since: options.since,
      })) as unknown as Buffer;

      let lines = demuxDockerBuffer(
        Buffer.isBuffer(logBuffer) ? logBuffer : Buffer.from(String(logBuffer)),
        tty,
      );

      if (options.search && options.search.trim().length > 0) {
        const q = options.search.trim().toLowerCase();
        lines = lines.filter((line) => line.message.toLowerCase().includes(q));
      }

      return lines;
    } catch (err) {
      return normalizeError(err, 'Container logs', id);
    }
  }

  async streamContainerLogs(
    id: string,
    tail: number,
    onLine: (line: ContainerLogLine) => void,
    onError: (err: Error) => void,
  ): Promise<() => void> {
    try {
      const container = this.docker.getContainer(id);
      const inspect = await container.inspect();
      const tty = Boolean(inspect.Config?.Tty);

      const stream = (await container.logs({
        follow: true,
        stdout: true,
        stderr: true,
        timestamps: true,
        tail,
      })) as unknown as NodeJS.ReadableStream & { destroy?: () => void };

      let counter = 0;

      if (tty) {
        let remainder = '';
        stream.on('data', (chunk: Buffer) => {
          const text = remainder + chunk.toString('utf8');
          const parts = text.split('\n');
          remainder = parts.pop() ?? '';
          for (const part of parts) {
            const parsed = parseDockerTimestampedLine(part, 'stdout', counter++);
            if (parsed) onLine(parsed);
          }
        });
      } else {
        const stdout = new PassThrough();
        const stderr = new PassThrough();
        this.docker.modem.demuxStream(stream, stdout, stderr);

        const attachHandler = (pass: PassThrough, streamKind: 'stdout' | 'stderr') => {
          let remainder = '';
          pass.on('data', (chunk: Buffer) => {
            const text = remainder + chunk.toString('utf8');
            const parts = text.split('\n');
            remainder = parts.pop() ?? '';
            for (const part of parts) {
              const parsed = parseDockerTimestampedLine(part, streamKind, counter++);
              if (parsed) onLine(parsed);
            }
          });
        };

        attachHandler(stdout, 'stdout');
        attachHandler(stderr, 'stderr');
      }

      stream.on('error', (err: Error) => onError(err));

      return () => {
        try {
          stream.destroy?.();
        } catch {
          // Ignore stream cleanup errors
        }
      };
    } catch (err) {
      return normalizeError(err, 'Container log stream', id);
    }
  }

  async performContainerAction(
    id: string,
    action: ContainerAction,
    timeoutSeconds = 10,
  ): Promise<void> {
    if (this.readOnly) {
      throw new ReadOnlyDockerProxyError(action);
    }

    try {
      const container = this.docker.getContainer(id);
      switch (action) {
        case 'start':
          await container.start();
          return;
        case 'stop':
          await container.stop({ t: timeoutSeconds });
          return;
        case 'restart':
          await container.restart({ t: timeoutSeconds });
          return;
        case 'pause':
          await container.pause();
          return;
        case 'unpause':
          await container.unpause();
          return;
      }
    } catch (err) {
      return normalizeError(err, 'Container', id);
    }
  }

  async listNetworks(): Promise<NetworkSummary[]> {
    try {
      const rawNetworks = await this.docker.listNetworks();
      return rawNetworks.map((net) => {
        const ipamConfigs: NetworkIpamConfig[] = (net.IPAM?.Config ?? []).map((cfg) => ({
          subnet: cfg.Subnet,
          gateway: cfg.Gateway,
          ipRange: cfg.IPRange,
        }));
        const containers = net.Containers ?? {};
        const connectedContainerIds = Object.keys(containers);

        return {
          id: net.Id,
          shortId: net.Id.slice(0, 12),
          name: net.Name,
          driver: net.Driver || 'bridge',
          scope: net.Scope || 'local',
          internal: Boolean(net.Internal),
          attachable: Boolean(net.Attachable),
          ingress: Boolean(net.Ingress),
          enableIPv6: Boolean(net.EnableIPv6),
          subnet: ipamConfigs[0]?.subnet ?? null,
          gateway: ipamConfigs[0]?.gateway ?? null,
          ipamDriver: net.IPAM?.Driver || 'default',
          ipamConfigs,
          connectedContainersCount: connectedContainerIds.length,
          connectedContainerIds,
          labels: net.Labels ?? {},
          createdAt: (net as unknown as { Created?: string }).Created ?? null,
        };
      });
    } catch (err) {
      return normalizeError(err, 'Networks');
    }
  }

  async inspectNetwork(id: string): Promise<NetworkDetail> {
    try {
      const network = this.docker.getNetwork(id);
      const [info, allContainers] = await Promise.all([
        network.inspect(),
        this.listContainers(false),
      ]);

      const containerById = new Map(allContainers.map((c) => [c.id, c]));
      const ipamConfigs: NetworkIpamConfig[] = (info.IPAM?.Config ?? []).map((cfg) => ({
        subnet: cfg.Subnet,
        gateway: cfg.Gateway,
        ipRange: cfg.IPRange,
      }));

      const rawContainers = info.Containers ?? {};
      const connectedContainers: NetworkContainerEndpoint[] = Object.entries(rawContainers).map(
        ([cid, endpoint]) => {
          const matched = containerById.get(cid);
          return {
            containerId: cid,
            shortId: cid.slice(0, 12),
            containerName: endpoint.Name || matched?.name || cid.slice(0, 12),
            ipv4Address: endpoint.IPv4Address || '',
            ipv6Address: endpoint.IPv6Address || '',
            macAddress: endpoint.MacAddress || '',
            state: (matched?.state ?? 'running') as ContainerState,
            stackName: matched?.stackName ?? null,
          };
        },
      );

      return {
        id: info.Id,
        shortId: info.Id.slice(0, 12),
        name: info.Name,
        driver: info.Driver || 'bridge',
        scope: info.Scope || 'local',
        internal: Boolean(info.Internal),
        attachable: Boolean(info.Attachable),
        ingress: Boolean(info.Ingress),
        enableIPv6: Boolean(info.EnableIPv6),
        subnet: ipamConfigs[0]?.subnet ?? null,
        gateway: ipamConfigs[0]?.gateway ?? null,
        ipamDriver: info.IPAM?.Driver || 'default',
        ipamConfigs,
        connectedContainersCount: connectedContainers.length,
        connectedContainerIds: connectedContainers.map((c) => c.containerId),
        labels: info.Labels ?? {},
        createdAt: info.Created ?? null,
        containers: connectedContainers,
        options: info.Options ?? {},
      };
    } catch (err) {
      return normalizeError(err, 'Network', id);
    }
  }

  async listVolumes(): Promise<VolumeSummary[]> {
    try {
      const [volResponse, containers] = await Promise.all([
        this.docker.listVolumes(),
        this.listContainers(false),
      ]);

      const volumes = volResponse.Volumes ?? [];
      return volumes.map((vol) => {
        const attached = containers.filter((c) =>
          c.mounts.some((m) => m.type === 'volume' && (m.name === vol.Name || m.source === vol.Mountpoint)),
        );
        const usageData = (vol as unknown as { UsageData?: { Size?: number; RefCount?: number } }).UsageData;

        return {
          name: vol.Name,
          driver: vol.Driver || 'local',
          mountpoint: vol.Mountpoint || '',
          scope: vol.Scope || 'local',
          createdAt: (vol as unknown as { CreatedAt?: string }).CreatedAt ?? null,
          labels: vol.Labels ?? {},
          associatedContainersCount: attached.length,
          associatedContainerNames: attached.map((c) => c.name),
          usageBytes: usageData && typeof usageData.Size === 'number' && usageData.Size >= 0 ? usageData.Size : null,
          refCount:
            usageData && typeof usageData.RefCount === 'number' && usageData.RefCount >= 0
              ? usageData.RefCount
              : null,
        };
      });
    } catch (err) {
      return normalizeError(err, 'Volumes');
    }
  }

  async inspectVolume(name: string): Promise<VolumeDetail> {
    try {
      const volume = this.docker.getVolume(name);
      const [info, containers] = await Promise.all([
        volume.inspect(),
        this.listContainers(false),
      ]);

      const attachedContainers: VolumeContainerMount[] = [];
      for (const container of containers) {
        for (const mount of container.mounts) {
          if (
            mount.type === 'volume' &&
            (mount.name === info.Name || mount.source === info.Mountpoint)
          ) {
            attachedContainers.push({
              containerId: container.id,
              shortId: container.shortId,
              containerName: container.name,
              state: container.state,
              destination: mount.destination,
              rw: mount.rw,
              mode: mount.mode,
            });
          }
        }
      }

      const usageData = (info as unknown as { UsageData?: { Size?: number; RefCount?: number } }).UsageData;
      const usageBytes =
        usageData && typeof usageData.Size === 'number' && usageData.Size >= 0
          ? usageData.Size
          : null;

      return {
        name: info.Name,
        driver: info.Driver || 'local',
        mountpoint: info.Mountpoint || '',
        scope: info.Scope || 'local',
        createdAt: (info as unknown as { CreatedAt?: string }).CreatedAt ?? null,
        labels: info.Labels ?? {},
        associatedContainersCount: attachedContainers.length,
        associatedContainerNames: attachedContainers.map((c) => c.containerName),
        usageBytes,
        refCount:
          usageData && typeof usageData.RefCount === 'number' && usageData.RefCount >= 0
            ? usageData.RefCount
            : null,
        options: info.Options ?? {},
        status: (info.Status as Record<string, unknown>) ?? {},
        containers: attachedContainers,
        usageNote:
          usageBytes !== null
            ? 'Volume size reported by Docker Engine UsageData.'
            : 'Docker volume inspect does not report exact disk consumption without running system df; container writable layer sizes are intentionally excluded.',
      };
    } catch (err) {
      return normalizeError(err, 'Volume', name);
    }
  }

  async listImages(): Promise<ImageSummary[]> {
    try {
      const [rawImages, containers] = await Promise.all([
        this.docker.listImages(),
        this.listContainers(false),
      ]);

      return rawImages.map((img) => {
        const usingCount = containers.filter((c) => c.imageId === img.Id).length;
        return {
          id: img.Id,
          shortId: img.Id.replace(/^sha256:/, '').slice(0, 12),
          repoTags: img.RepoTags ?? ['<none>:<none>'],
          repoDigests: img.RepoDigests ?? [],
          sizeBytes: img.Size ?? 0,
          virtualSizeBytes: img.VirtualSize ?? img.Size ?? 0,
          createdAt: new Date(img.Created * 1000).toISOString(),
          containersUsing: usingCount,
          labels: img.Labels ?? {},
        };
      });
    } catch (err) {
      return normalizeError(err, 'Images');
    }
  }

  async subscribeEvents(
    onEvent: (event: DockerEventItem) => void,
    onError: (err: Error) => void,
  ): Promise<() => void> {
    try {
      const stream = (await this.docker.getEvents()) as unknown as NodeJS.ReadableStream & {
        destroy?: () => void;
      };
      let buffer = '';

      stream.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const raw = JSON.parse(line) as {
              Type?: string;
              Action?: string;
              Actor?: { ID?: string; Attributes?: Record<string, string> };
              timeNano?: number;
              time?: number;
            };

            const validType =
              raw.Type === 'container' ||
              raw.Type === 'network' ||
              raw.Type === 'volume' ||
              raw.Type === 'image' ||
              raw.Type === 'daemon'
                ? raw.Type
                : 'other';

            const timestamp = raw.timeNano
              ? new Date(Math.floor(raw.timeNano / 1_000_000)).toISOString()
              : raw.time
                ? new Date(raw.time * 1000).toISOString()
                : new Date().toISOString();

            const attrs = raw.Actor?.Attributes ?? {};
            onEvent({
              id: `${timestamp}-${raw.Actor?.ID ?? 'daemon'}-${raw.Action ?? 'event'}`,
              timestamp,
              type: validType,
              action: raw.Action ?? 'unknown',
              actorId: raw.Actor?.ID ?? '',
              actorName: attrs.name || attrs.image || (raw.Actor?.ID ?? '').slice(0, 12),
              attributes: attrs,
            });
          } catch {
            // Skip malformed JSON fragment
          }
        }
      });

      stream.on('error', (err: Error) => onError(err));

      return () => {
        try {
          stream.destroy?.();
        } catch {
          // Ignore cleanup errors
        }
      };
    } catch (err) {
      onError(err instanceof Error ? err : new Error('Failed to subscribe to Docker events'));
      return () => undefined;
    }
  }
}
