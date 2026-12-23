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
import { sanitizeEnvList } from '@docker-universe/shared';
import { env } from '../../config/env.js';
import { NotFoundError, ReadOnlyDockerProxyError } from '../../utils/errors.js';
import { collectHostMetrics } from '../../utils/hostMetrics.js';
import type { DockerAdapter, LogQueryOptions } from './DockerAdapter.js';

interface MockContainerRecord {
  detail: ContainerDetail;
  baseCpu: number;
  baseMemBytes: number;
  memLimitBytes: number;
  logs: ContainerLogLine[];
}

export class MockDockerAdapter implements DockerAdapter {
  public readonly mode = 'mock' as const;
  public readonly hostId = 'local-docker';
  public readonly readOnly: boolean;

  private containers: Map<string, MockContainerRecord> = new Map();
  private networks: Map<string, NetworkSummary> = new Map();
  private volumes: Map<string, VolumeSummary> = new Map();
  private images: ImageSummary[] = [];
  private eventListeners: Set<(event: DockerEventItem) => void> = new Set();

  constructor() {
    this.readOnly = env.DOCKER_READ_ONLY;
    this.seedInitialState();
  }

  private seedInitialState(): void {
    const now = Date.now();
    const hourAgo = new Date(now - 3600_000 * 14).toISOString();
    const twoDaysAgo = new Date(now - 86400_000 * 2).toISOString();

    const makeStats = (id: string, cpu: number, mem: number, limit: number): ContainerStats => ({
      containerId: id,
      timestamp: new Date().toISOString(),
      cpuPercent: cpu,
      memoryUsageBytes: mem,
      memoryLimitBytes: limit,
      memoryPercent: Number(((mem / limit) * 100).toFixed(2)),
      networkRxBytes: Math.floor(Math.random() * 50_000_000) + 12_000_000,
      networkTxBytes: Math.floor(Math.random() * 30_000_000) + 6_000_000,
      blockReadBytes: 42_000_000,
      blockWriteBytes: 18_500_000,
      pids: 24,
    });

    const seedSpecs: Array<{
      id: string;
      name: string;
      image: string;
      tag: string;
      stackName: string | null;
      service: string | null;
      state: ContainerDetail['state'];
      health: ContainerDetail['health'];
      networks: Array<{ id: string; name: string; ip: string; gw: string }>;
      mounts: ContainerDetail['mounts'];
      ports: ContainerDetail['ports'];
      envRaw: string[];
      baseCpu: number;
      baseMem: number;
      limit: number;
    }> = [
      {
        id: 'c101a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c101',
        name: 'edge-traefik',
        image: 'traefik',
        tag: 'v3.2',
        stackName: 'edge-gateway',
        service: 'traefik',
        state: 'running',
        health: 'healthy',
        networks: [{ id: 'net-proxy', name: 'proxy_edge', ip: '172.22.0.2', gw: '172.22.0.1' }],
        mounts: [
          {
            type: 'volume',
            name: 'traefik_certs',
            source: '/var/lib/docker/volumes/traefik_certs/_data',
            destination: '/letsencrypt',
            mode: 'rw',
            rw: true,
          },
        ],
        ports: [
          { ip: '0.0.0.0', privatePort: 80, publicPort: 80, protocol: 'tcp' },
          { ip: '0.0.0.0', privatePort: 443, publicPort: 443, protocol: 'tcp' },
        ],
        envRaw: ['TRAEFIK_LOG_LEVEL=INFO', 'CF_API_TOKEN=live_cf_secret_987654'],
        baseCpu: 4.2,
        baseMem: 92 * 1024 * 1024,
        limit: 512 * 1024 * 1024,
      },
      {
        id: 'c202a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c202',
        name: 'core-api-gateway',
        image: 'ghcr.io/acme/api-gateway',
        tag: '2.4.1',
        stackName: 'ecommerce-core',
        service: 'api-gateway',
        state: 'running',
        health: 'healthy',
        networks: [
          { id: 'net-proxy', name: 'proxy_edge', ip: '172.22.0.10', gw: '172.22.0.1' },
          { id: 'net-ecom', name: 'ecommerce_internal', ip: '172.23.0.10', gw: '172.23.0.1' },
        ],
        mounts: [],
        ports: [{ privatePort: 8080, protocol: 'tcp' }],
        envRaw: [
          'NODE_ENV=production',
          'PORT=8080',
          'JWT_SECRET=prod-jwt-signing-secret-xyz',
          'DATABASE_URL=postgres://app:secretpass@core-postgres:5432/shop',
        ],
        baseCpu: 18.6,
        baseMem: 310 * 1024 * 1024,
        limit: 1024 * 1024 * 1024,
      },
      {
        id: 'c303a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c303',
        name: 'core-orders-worker',
        image: 'ghcr.io/acme/orders-worker',
        tag: '2.4.1',
        stackName: 'ecommerce-core',
        service: 'orders-worker',
        state: 'running',
        health: 'unhealthy',
        networks: [{ id: 'net-ecom', name: 'ecommerce_internal', ip: '172.23.0.11', gw: '172.23.0.1' }],
        mounts: [],
        ports: [],
        envRaw: ['QUEUE_CONCURRENCY=8', 'STRIPE_API_KEY=sk_live_mocked_token_42'],
        baseCpu: 31.4,
        baseMem: 440 * 1024 * 1024,
        limit: 1024 * 1024 * 1024,
      },
      {
        id: 'c404a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c404',
        name: 'core-postgres',
        image: 'postgres',
        tag: '16-alpine',
        stackName: 'ecommerce-core',
        service: 'postgres',
        state: 'running',
        health: 'healthy',
        networks: [{ id: 'net-ecom', name: 'ecommerce_internal', ip: '172.23.0.20', gw: '172.23.0.1' }],
        mounts: [
          {
            type: 'volume',
            name: 'ecommerce_pg_data',
            source: '/var/lib/docker/volumes/ecommerce_pg_data/_data',
            destination: '/var/lib/postgresql/data',
            mode: 'rw',
            rw: true,
          },
        ],
        ports: [{ privatePort: 5432, protocol: 'tcp' }],
        envRaw: ['POSTGRES_USER=app', 'POSTGRES_PASSWORD=pg_super_secret_pw', 'POSTGRES_DB=shop'],
        baseCpu: 11.2,
        baseMem: 620 * 1024 * 1024,
        limit: 2048 * 1024 * 1024,
      },
      {
        id: 'c505a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c505',
        name: 'obs-prometheus',
        image: 'prom/prometheus',
        tag: 'v2.54.1',
        stackName: 'observability',
        service: 'prometheus',
        state: 'running',
        health: 'healthy',
        networks: [
          { id: 'net-obs', name: 'observability_net', ip: '172.24.0.10', gw: '172.24.0.1' },
          { id: 'net-ecom', name: 'ecommerce_internal', ip: '172.23.0.30', gw: '172.23.0.1' },
        ],
        mounts: [
          {
            type: 'volume',
            name: 'prometheus_tsdb',
            source: '/var/lib/docker/volumes/prometheus_tsdb/_data',
            destination: '/prometheus',
            mode: 'rw',
            rw: true,
          },
        ],
        ports: [{ ip: '127.0.0.1', privatePort: 9090, publicPort: 9090, protocol: 'tcp' }],
        envRaw: ['RETENTION_TIME=15d'],
        baseCpu: 8.5,
        baseMem: 510 * 1024 * 1024,
        limit: 1536 * 1024 * 1024,
      },
      {
        id: 'c606a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c606',
        name: 'obs-grafana',
        image: 'grafana/grafana',
        tag: '11.3.0',
        stackName: 'observability',
        service: 'grafana',
        state: 'running',
        health: 'healthy',
        networks: [
          { id: 'net-obs', name: 'observability_net', ip: '172.24.0.11', gw: '172.24.0.1' },
          { id: 'net-proxy', name: 'proxy_edge', ip: '172.22.0.15', gw: '172.22.0.1' },
        ],
        mounts: [
          {
            type: 'volume',
            name: 'grafana_storage',
            source: '/var/lib/docker/volumes/grafana_storage/_data',
            destination: '/var/lib/grafana',
            mode: 'rw',
            rw: true,
          },
        ],
        ports: [{ ip: '127.0.0.1', privatePort: 3000, publicPort: 3000, protocol: 'tcp' }],
        envRaw: ['GF_SECURITY_ADMIN_USER=admin', 'GF_SECURITY_ADMIN_PASSWORD=grafana_secret_pass'],
        baseCpu: 3.1,
        baseMem: 190 * 1024 * 1024,
        limit: 512 * 1024 * 1024,
      },
      {
        id: 'c707a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c707',
        name: 'standalone-redis-cache',
        image: 'redis',
        tag: '7.4-alpine',
        stackName: null,
        service: null,
        state: 'running',
        health: 'healthy',
        networks: [{ id: 'net-ecom', name: 'ecommerce_internal', ip: '172.23.0.40', gw: '172.23.0.1' }],
        mounts: [
          {
            type: 'volume',
            name: 'redis_cache_data',
            source: '/var/lib/docker/volumes/redis_cache_data/_data',
            destination: '/data',
            mode: 'rw',
            rw: true,
          },
        ],
        ports: [{ privatePort: 6379, protocol: 'tcp' }],
        envRaw: ['REDIS_PASSWORD=redis_auth_token_99'],
        baseCpu: 2.8,
        baseMem: 74 * 1024 * 1024,
        limit: 256 * 1024 * 1024,
      },
      {
        id: 'c808a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c808',
        name: 'db-nightly-backup',
        image: 'alpine',
        tag: '3.20',
        stackName: null,
        service: null,
        state: 'exited',
        health: 'none',
        networks: [{ id: 'net-ecom', name: 'ecommerce_internal', ip: '', gw: '' }],
        mounts: [],
        ports: [],
        envRaw: ['BACKUP_BUCKET=s3://acme-db-backups', 'AWS_SECRET_ACCESS_KEY=aws_mock_secret_123'],
        baseCpu: 0,
        baseMem: 0,
        limit: 256 * 1024 * 1024,
      },
    ];

    for (const spec of seedSpecs) {
      const labels: Record<string, string> = {};
      if (spec.stackName) {
        labels['com.docker.compose.project'] = spec.stackName;
        labels['com.docker.compose.service'] = spec.service ?? spec.name;
      }

      const detail: ContainerDetail = {
        id: spec.id,
        shortId: spec.id.slice(0, 12),
        name: spec.name,
        image: spec.image,
        imageTag: spec.tag,
        imageId: `sha256:${spec.id}`,
        command: 'docker-entrypoint.sh',
        createdAt: twoDaysAgo,
        startedAt: spec.state === 'running' ? hourAgo : null,
        uptimeSeconds: spec.state === 'running' ? Math.floor((now - Date.parse(hourAgo)) / 1000) : null,
        state: spec.state,
        statusText: spec.state === 'running' ? `Up 14 hours (${spec.health})` : 'Exited (0) 3 hours ago',
        health: spec.health,
        stackName: spec.stackName,
        composeService: spec.service,
        networks: spec.networks.map((n) => n.name),
        networkAttachments: spec.networks.map((n) => ({
          networkId: n.id,
          networkName: n.name,
          ipAddress: n.ip,
          gateway: n.gw,
          macAddress: `02:42:ac:17:00:${n.ip.split('.').pop() || '10'}`,
          aliases: [spec.service ?? spec.name],
        })),
        mounts: spec.mounts,
        ports: spec.ports,
        labels,
        stats:
          spec.state === 'running'
            ? makeStats(spec.id, spec.baseCpu, spec.baseMem, spec.limit)
            : null,
        restartCount: spec.health === 'unhealthy' ? 3 : 0,
        restartPolicy: { name: 'unless-stopped', maximumRetryCount: 0 },
        env: sanitizeEnvList(spec.envRaw),
        platform: 'linux',
        hostname: spec.id.slice(0, 12),
        workingDir: '/app',
        entrypoint: ['docker-entrypoint.sh'],
        cmd: ['start'],
        privileged: false,
        tty: false,
      };

      const logs: ContainerLogLine[] = [
        {
          id: `${spec.id}-l1`,
          timestamp: new Date(now - 120_000).toISOString(),
          stream: 'stdout',
          message: `[${spec.name}] Bootstrapping service (${spec.image}:${spec.tag})`,
        },
        {
          id: `${spec.id}-l2`,
          timestamp: new Date(now - 60_000).toISOString(),
          stream: spec.health === 'unhealthy' ? 'stderr' : 'stdout',
          message:
            spec.health === 'unhealthy'
              ? `[${spec.name}] WARN: Upstream payment queue latency exceeded threshold (2450ms)`
              : `[${spec.name}] Health check passed; accepting connections`,
        },
      ];

      this.containers.set(spec.id, {
        detail,
        baseCpu: spec.baseCpu,
        baseMemBytes: spec.baseMem,
        memLimitBytes: spec.limit,
        logs,
      });
    }

    const netDefs: Array<{ id: string; name: string; driver: string; internal: boolean; subnet: string; gw: string }> = [
      { id: 'net-proxy', name: 'proxy_edge', driver: 'bridge', internal: false, subnet: '172.22.0.0/16', gw: '172.22.0.1' },
      { id: 'net-ecom', name: 'ecommerce_internal', driver: 'bridge', internal: true, subnet: '172.23.0.0/16', gw: '172.23.0.1' },
      { id: 'net-obs', name: 'observability_net', driver: 'bridge', internal: false, subnet: '172.24.0.0/16', gw: '172.24.0.1' },
    ];

    for (const nd of netDefs) {
      const attached = Array.from(this.containers.values())
        .filter((c) => c.detail.networks.includes(nd.name))
        .map((c) => c.detail.id);
      this.networks.set(nd.id, {
        id: nd.id,
        shortId: nd.id,
        name: nd.name,
        driver: nd.driver,
        scope: 'local',
        internal: nd.internal,
        attachable: true,
        ingress: false,
        enableIPv6: false,
        subnet: nd.subnet,
        gateway: nd.gw,
        ipamDriver: 'default',
        ipamConfigs: [{ subnet: nd.subnet, gateway: nd.gw }],
        connectedContainersCount: attached.length,
        connectedContainerIds: attached,
        labels: { 'com.docker.universe.managed': 'simulated' },
        createdAt: twoDaysAgo,
      });
    }

    const volNames = ['traefik_certs', 'ecommerce_pg_data', 'prometheus_tsdb', 'grafana_storage', 'redis_cache_data'];
    for (const vName of volNames) {
      const attached = Array.from(this.containers.values())
        .filter((c) => c.detail.mounts.some((m) => m.name === vName))
        .map((c) => c.detail.name);
      this.volumes.set(vName, {
        name: vName,
        driver: 'local',
        mountpoint: `/var/lib/docker/volumes/${vName}/_data`,
        scope: 'local',
        createdAt: twoDaysAgo,
        labels: {},
        associatedContainersCount: attached.length,
        associatedContainerNames: attached,
        usageBytes: null,
        refCount: attached.length,
      });
    }

    this.images = Array.from(this.containers.values()).map((rec) => ({
      id: rec.detail.imageId,
      shortId: rec.detail.shortId,
      repoTags: [`${rec.detail.image}:${rec.detail.imageTag}`],
      repoDigests: [],
      sizeBytes: 145 * 1024 * 1024,
      virtualSizeBytes: 145 * 1024 * 1024,
      createdAt: twoDaysAgo,
      containersUsing: 1,
      labels: {},
    }));
  }

  private findContainer(idOrName: string): MockContainerRecord {
    const direct = this.containers.get(idOrName);
    if (direct) return direct;
    for (const rec of this.containers.values()) {
      if (rec.detail.shortId === idOrName || rec.detail.name === idOrName) {
        return rec;
      }
    }
    throw new NotFoundError('Container', idOrName);
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async getHostInfo(): Promise<HostInfo> {
    const all = Array.from(this.containers.values()).map((r) => r.detail);
    return {
      id: this.hostId,
      name: 'mock-universe-node-01',
      mode: 'mock',
      endpoint: 'mock://docker-engine',
      readOnly: this.readOnly,
      connected: true,
      dockerVersion: '27.4.1-mock',
      apiVersion: '1.47',
      os: 'Ubuntu 24.04 LTS (Mock Adapter)',
      architecture: 'x86_64',
      totalContainers: all.length,
      runningContainers: all.filter((c) => c.state === 'running').length,
      stoppedContainers: all.filter((c) => c.state === 'exited' || c.state === 'dead').length,
      imagesCount: this.images.length,
      lastCheckedAt: new Date().toISOString(),
    };
  }

  async getHostMetrics(): Promise<HostMetrics> {
    return collectHostMetrics(this.hostId, {
      dockerVersion: '27.4.1-mock',
      dockerApiVersion: '1.47',
      kernelVersion: '6.8.0-generic',
      operatingSystem: 'Ubuntu 24.04 LTS (Mock Adapter)',
      architecture: 'x86_64',
      hostname: 'mock-universe-node-01',
    });
  }

  async listContainers(includeStats = true): Promise<ContainerSummary[]> {
    const list: ContainerSummary[] = [];
    for (const rec of this.containers.values()) {
      if (includeStats && rec.detail.state === 'running') {
        rec.detail.stats = await this.getContainerStats(rec.detail.id);
      }
      list.push({ ...rec.detail });
    }
    return list;
  }

  async inspectContainer(id: string): Promise<ContainerDetail> {
    const rec = this.findContainer(id);
    if (rec.detail.state === 'running') {
      rec.detail.stats = await this.getContainerStats(rec.detail.id);
    }
    return { ...rec.detail };
  }

  async getContainerStats(id: string): Promise<ContainerStats> {
    const rec = this.findContainer(id);
    if (rec.detail.state !== 'running') {
      return {
        containerId: rec.detail.id,
        timestamp: new Date().toISOString(),
        cpuPercent: 0,
        memoryUsageBytes: 0,
        memoryLimitBytes: rec.memLimitBytes,
        memoryPercent: 0,
        networkRxBytes: 0,
        networkTxBytes: 0,
        blockReadBytes: 0,
        blockWriteBytes: 0,
        pids: 0,
      };
    }

    const jitter = (Math.random() - 0.5) * 4;
    const cpu = Number(Math.max(0.2, rec.baseCpu + jitter).toFixed(2));
    const memJitter = Math.floor((Math.random() - 0.5) * 8 * 1024 * 1024);
    const mem = Math.max(10 * 1024 * 1024, rec.baseMemBytes + memJitter);
    const prevRx = rec.detail.stats?.networkRxBytes ?? 15_000_000;
    const prevTx = rec.detail.stats?.networkTxBytes ?? 9_000_000;

    return {
      containerId: rec.detail.id,
      timestamp: new Date().toISOString(),
      cpuPercent: cpu,
      memoryUsageBytes: mem,
      memoryLimitBytes: rec.memLimitBytes,
      memoryPercent: Number(((mem / rec.memLimitBytes) * 100).toFixed(2)),
      networkRxBytes: prevRx + Math.floor(Math.random() * 64_000),
      networkTxBytes: prevTx + Math.floor(Math.random() * 48_000),
      blockReadBytes: (rec.detail.stats?.blockReadBytes ?? 40_000_000) + 4096,
      blockWriteBytes: (rec.detail.stats?.blockWriteBytes ?? 16_000_000) + 8192,
      pids: 24,
    };
  }

  async getContainerLogs(id: string, options: LogQueryOptions = {}): Promise<ContainerLogLine[]> {
    const rec = this.findContainer(id);
    let lines = [...rec.logs];
    if (options.stream && options.stream !== 'all') {
      lines = lines.filter((l) => l.stream === options.stream);
    }
    if (options.search && options.search.trim().length > 0) {
      const q = options.search.trim().toLowerCase();
      lines = lines.filter((l) => l.message.toLowerCase().includes(q));
    }
    const tail = options.tail ?? 200;
    return lines.slice(-tail);
  }

  async streamContainerLogs(
    id: string,
    tail: number,
    onLine: (line: ContainerLogLine) => void,
  ): Promise<() => void> {
    const rec = this.findContainer(id);
    for (const line of rec.logs.slice(-tail)) {
      onLine(line);
    }
    const timer = setInterval(() => {
      if (rec.detail.state !== 'running') return;
      const line: ContainerLogLine = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        stream: rec.detail.health === 'unhealthy' && Math.random() > 0.6 ? 'stderr' : 'stdout',
        message: `[${rec.detail.name}] heartbeat cpu=${rec.detail.stats?.cpuPercent ?? rec.baseCpu}% active_reqs=${Math.floor(Math.random() * 35) + 1}`,
      };
      rec.logs.push(line);
      if (rec.logs.length > 500) rec.logs.shift();
      onLine(line);
    }, 3000);

    return () => clearInterval(timer);
  }

  async performContainerAction(id: string, action: ContainerAction): Promise<void> {
    if (this.readOnly) {
      throw new ReadOnlyDockerProxyError(action);
    }
    const rec = this.findContainer(id);
    const nowIso = new Date().toISOString();

    switch (action) {
      case 'start':
        rec.detail.state = 'running';
        rec.detail.startedAt = nowIso;
        rec.detail.uptimeSeconds = 0;
        rec.detail.statusText = 'Up less than a minute';
        break;
      case 'stop':
        rec.detail.state = 'exited';
        rec.detail.startedAt = null;
        rec.detail.uptimeSeconds = null;
        rec.detail.statusText = 'Exited (0) just now';
        rec.detail.stats = null;
        break;
      case 'restart':
        rec.detail.state = 'running';
        rec.detail.startedAt = nowIso;
        rec.detail.uptimeSeconds = 0;
        rec.detail.restartCount += 1;
        rec.detail.statusText = 'Up less than a minute';
        break;
      case 'pause':
        rec.detail.state = 'paused';
        rec.detail.statusText = 'Up (Paused)';
        break;
      case 'unpause':
        rec.detail.state = 'running';
        rec.detail.statusText = 'Up';
        break;
    }

    const evt: DockerEventItem = {
      id: `${Date.now()}-${rec.detail.shortId}-${action}`,
      timestamp: nowIso,
      type: 'container',
      action,
      actorId: rec.detail.id,
      actorName: rec.detail.name,
      attributes: { image: `${rec.detail.image}:${rec.detail.imageTag}` },
    };
    for (const listener of this.eventListeners) {
      listener(evt);
    }
  }

  async listNetworks(): Promise<NetworkSummary[]> {
    return Array.from(this.networks.values());
  }

  async inspectNetwork(id: string): Promise<NetworkDetail> {
    const net =
      this.networks.get(id) ??
      Array.from(this.networks.values()).find((n) => n.name === id);
    if (!net) throw new NotFoundError('Network', id);

    const attached = Array.from(this.containers.values())
      .filter((c) => c.detail.networks.includes(net.name))
      .map((c) => {
        const attachment = c.detail.networkAttachments.find((a) => a.networkName === net.name);
        return {
          containerId: c.detail.id,
          shortId: c.detail.shortId,
          containerName: c.detail.name,
          ipv4Address: attachment?.ipAddress || '',
          ipv6Address: '',
          macAddress: attachment?.macAddress || '',
          state: c.detail.state,
          stackName: c.detail.stackName,
        };
      });

    return {
      ...net,
      containers: attached,
      options: {},
    };
  }

  async listVolumes(): Promise<VolumeSummary[]> {
    return Array.from(this.volumes.values());
  }

  async inspectVolume(name: string): Promise<VolumeDetail> {
    const vol = this.volumes.get(name);
    if (!vol) throw new NotFoundError('Volume', name);

    const containers = Array.from(this.containers.values()).flatMap((c) =>
      c.detail.mounts
        .filter((m) => m.name === vol.name)
        .map((m) => ({
          containerId: c.detail.id,
          shortId: c.detail.shortId,
          containerName: c.detail.name,
          state: c.detail.state,
          destination: m.destination,
          rw: m.rw,
          mode: m.mode,
        })),
    );

    return {
      ...vol,
      options: {},
      status: {},
      containers,
      usageNote:
        'Simulated adapter: exact volume byte usage is unavailable without Docker system df.',
    };
  }

  async listImages(): Promise<ImageSummary[]> {
    return this.images;
  }

  async subscribeEvents(onEvent: (event: DockerEventItem) => void): Promise<() => void> {
    this.eventListeners.add(onEvent);
    return () => {
      this.eventListeners.delete(onEvent);
    };
  }
}
