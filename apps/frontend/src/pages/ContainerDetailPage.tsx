import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Lock,
  Radio,
  Search,
  Terminal,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ContainerDetail,
  ContainerLogLine,
  ContainerStats,
  ContainerStatsPoint,
} from '@docker-universe/shared';
import { formatBytes, formatPercent, formatUptime } from '@docker-universe/shared';
import { ContainerStateBadge, HealthBadge } from '@/components/common/StatusBadge';
import { ContainerActionsToolbar } from '@/components/containers/ContainerActionsToolbar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useRealtime } from '@/contexts/RealtimeContext';
import { API_BASE, apiRequest } from '@/lib/api';

const MAX_CLIENT_LOG_BUFFER = 1000;

export function ContainerDetailPage(): React.ReactElement {
  const { id = '' } = useParams();
  const { liveStats } = useRealtime();

  const [logTail, setLogTail] = React.useState(200);
  const [logStreamFilter, setLogStreamFilter] = React.useState<'all' | 'stdout' | 'stderr'>('all');
  const [logSearch, setLogSearch] = React.useState('');
  const [liveTailEnabled, setLiveTailEnabled] = React.useState(false);
  const [streamedLogs, setStreamedLogs] = React.useState<ContainerLogLine[]>([]);
  const [chartSeries, setChartSeries] = React.useState<ContainerStatsPoint[]>([]);

  const detailQuery = useQuery({
    queryKey: ['container', id],
    queryFn: () => apiRequest<ContainerDetail>(`/containers/${encodeURIComponent(id)}`),
    enabled: Boolean(id),
  });

  const statsQuery = useQuery({
    queryKey: ['container-stats', id],
    queryFn: () =>
      apiRequest<{ current: ContainerStats | null; history: ContainerStatsPoint[] }>(
        `/containers/${encodeURIComponent(id)}/stats?hours=1`,
      ),
    enabled: Boolean(id),
  });

  const logsQuery = useQuery({
    queryKey: ['container-logs', id, logTail, logStreamFilter, logSearch],
    queryFn: () => {
      const qs = new URLSearchParams({
        tail: String(logTail),
        stream: logStreamFilter,
      });
      if (logSearch.trim()) qs.set('search', logSearch.trim());
      return apiRequest<{ lines: ContainerLogLine[] }>(
        `/containers/${encodeURIComponent(id)}/logs?${qs.toString()}`,
      );
    },
    enabled: Boolean(id) && !liveTailEnabled,
  });

  React.useEffect(() => {
    if (statsQuery.data?.history) {
      setChartSeries(statsQuery.data.history);
    }
  }, [statsQuery.data?.history]);

  // Append live SSE stats to chart
  const latestLiveStats = liveStats[id];
  React.useEffect(() => {
    if (!latestLiveStats) return;
    setChartSeries((prev) => {
      const nextPoint: ContainerStatsPoint = {
        timestamp: latestLiveStats.timestamp,
        cpuPercent: latestLiveStats.cpuPercent,
        memoryUsageBytes: latestLiveStats.memoryUsageBytes,
        memoryPercent: latestLiveStats.memoryPercent,
        networkRxBytes: latestLiveStats.networkRxBytes,
        networkTxBytes: latestLiveStats.networkTxBytes,
        blockReadBytes: latestLiveStats.blockReadBytes,
        blockWriteBytes: latestLiveStats.blockWriteBytes,
      };
      const combined = [...prev, nextPoint];
      return combined.slice(-90);
    });
  }, [latestLiveStats]);

  // Live log streaming subscription via SSE
  React.useEffect(() => {
    if (!id || !liveTailEnabled) return;

    setStreamedLogs([]);
    const url = `${API_BASE}/containers/${encodeURIComponent(id)}/logs/stream?tail=${logTail}`;
    const source = new EventSource(url, { withCredentials: true });

    const handler = (evt: Event) => {
      try {
        const payload = JSON.parse(String((evt as MessageEvent).data)) as {
          containerId: string;
          line: ContainerLogLine;
        };
        if (payload.containerId !== id) return;
        setStreamedLogs((prev) => {
          const next = [...prev, payload.line];
          return next.length > MAX_CLIENT_LOG_BUFFER
            ? next.slice(next.length - MAX_CLIENT_LOG_BUFFER)
            : next;
        });
      } catch {
        // Ignore malformed SSE payload
      }
    };

    source.addEventListener('container:log', handler);
    return () => {
      source.removeEventListener('container:log', handler);
      source.close();
    };
  }, [id, liveTailEnabled, logTail]);

  if (detailQuery.isLoading) {
    return <div className="py-12 text-center text-sm text-slate-400">Inspecting container...</div>;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <Card className="p-6 text-sm text-rose-300">
        Container not found or unable to load container inspection data.
      </Card>
    );
  }

  const c = detailQuery.data;
  const activeStats = liveStats[c.id] ?? statsQuery.data?.current ?? c.stats;

  const displayedLogs = (liveTailEnabled ? streamedLogs : logsQuery.data?.lines ?? []).filter(
    (line) => {
      if (logStreamFilter !== 'all' && line.stream !== logStreamFilter) return false;
      if (logSearch.trim() && !line.message.toLowerCase().includes(logSearch.toLowerCase())) {
        return false;
      }
      return true;
    },
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/containers"
            className="mb-2 inline-flex items-center gap-1.5 text-xs text-sky-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Containers
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-white">{c.name}</h1>
            <ContainerStateBadge state={c.state} />
            <HealthBadge health={c.health} />
          </div>
          <p className="mt-1 font-mono text-xs text-slate-400">
            {c.image}:{c.imageTag} • ID: {c.shortId}
          </p>
        </div>

        <ContainerActionsToolbar
          containerId={c.id}
          containerName={c.name}
          state={c.state}
          onActionSuccess={() => void detailQuery.refetch()}
        />
      </div>

      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="resources">Resources &amp; Charts</TabsTrigger>
          <TabsTrigger value="config">Configuration</TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
        </TabsList>

        {/* General Tab */}
        <TabsContent value="general">
          <div className="grid gap-5 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Container Metadata</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Container ID</span>
                  <span className="font-mono text-xs text-slate-200">{c.id.slice(0, 24)}…</span>
                </div>
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Name</span>
                  <span className="font-medium text-white">{c.name}</span>
                </div>
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Image / Tag</span>
                  <span className="font-mono text-xs text-sky-300">
                    {c.image}:{c.imageTag}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Created</span>
                  <span className="font-mono text-xs text-slate-300">
                    {new Date(c.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Started</span>
                  <span className="font-mono text-xs text-slate-300">
                    {c.startedAt ? new Date(c.startedAt).toLocaleString() : '—'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Uptime</span>
                  <span className="font-mono text-xs text-emerald-300">
                    {formatUptime(c.uptimeSeconds)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Restart Count</span>
                  <span className="font-mono text-amber-300">{c.restartCount}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Runtime &amp; Stack Context</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Compose Stack</span>
                  {c.stackName ? (
                    <Link
                      to={`/stacks/${encodeURIComponent(c.stackName)}`}
                      className="font-medium text-sky-300 hover:underline"
                    >
                      {c.stackName}
                    </Link>
                  ) : (
                    <span className="text-amber-300">Unassigned (Standalone)</span>
                  )}
                </div>
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Platform</span>
                  <span className="font-mono text-xs text-slate-300">{c.platform}</span>
                </div>
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Hostname</span>
                  <span className="font-mono text-xs text-slate-300">{c.hostname || '—'}</span>
                </div>
                <div className="flex justify-between border-b border-slate-800/80 pb-2">
                  <span className="text-slate-400">Restart Policy</span>
                  <span className="font-mono text-xs text-slate-300">
                    {c.restartPolicy.name}
                    {c.restartPolicy.maximumRetryCount > 0
                      ? ` (max ${c.restartPolicy.maximumRetryCount})`
                      : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Command</span>
                  <span className="max-w-xs truncate font-mono text-xs text-slate-300">
                    {c.command || '—'}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Resources Tab */}
        <TabsContent value="resources" className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Card className="p-4">
              <div className="text-xs text-slate-400">CPU Usage</div>
              <div className="mt-1 font-mono text-xl font-bold text-sky-300">
                {formatPercent(activeStats?.cpuPercent)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-slate-400">Memory Usage</div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-300">
                {formatBytes(activeStats?.memoryUsageBytes)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-slate-400">Memory Limit</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-200">
                {formatBytes(activeStats?.memoryLimitBytes)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-slate-400">Memory %</div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-200">
                {formatPercent(activeStats?.memoryPercent)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-slate-400">Network RX / TX</div>
              <div className="mt-1 font-mono text-sm font-semibold text-cyan-300">
                {formatBytes(activeStats?.networkRxBytes)} /{' '}
                {formatBytes(activeStats?.networkTxBytes)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-slate-400">Block I/O (R / W)</div>
              <div className="mt-1 font-mono text-sm font-semibold text-indigo-300">
                {formatBytes(activeStats?.blockReadBytes)} /{' '}
                {formatBytes(activeStats?.blockWriteBytes)}
              </div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>CPU Percentage History</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="timestamp"
                      tickFormatter={(v) => new Date(String(v)).toLocaleTimeString()}
                      stroke="#64748b"
                      fontSize={11}
                    />
                    <YAxis stroke="#64748b" fontSize={11} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0a1226',
                        border: '1px solid rgba(56,189,248,0.3)',
                        borderRadius: '8px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="cpuPercent"
                      stroke="#38bdf8"
                      fill="#0ea5e9"
                      fillOpacity={0.22}
                      name="CPU %"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Memory Percentage History</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="timestamp"
                      tickFormatter={(v) => new Date(String(v)).toLocaleTimeString()}
                      stroke="#64748b"
                      fontSize={11}
                    />
                    <YAxis stroke="#64748b" fontSize={11} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0a1226',
                        border: '1px solid rgba(250,204,21,0.3)',
                        borderRadius: '8px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="memoryPercent"
                      stroke="#facc15"
                      fill="#eab308"
                      fillOpacity={0.2}
                      name="Memory %"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Configuration Tab */}
        <TabsContent value="config" className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Environment Variables */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Environment Variables ({c.env.length})</CardTitle>
                <Badge variant="default">
                  <Lock className="h-3 w-3" /> Secrets Masked
                </Badge>
              </CardHeader>
              <CardContent className="max-h-80 space-y-1.5 overflow-y-auto">
                {c.env.length === 0 ? (
                  <p className="text-sm text-slate-500">No environment variables configured.</p>
                ) : (
                  c.env.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-md border border-slate-800 bg-slate-950/60 px-3 py-1.5 font-mono text-xs"
                    >
                      <span className="font-semibold text-sky-300">{item.key}</span>
                      <span
                        className={
                          item.masked ? 'text-amber-300' : 'truncate text-slate-300'
                        }
                      >
                        {item.value}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Ports & Networks */}
            <Card>
              <CardHeader>
                <CardTitle>Published Ports &amp; Attached Networks</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase text-slate-400">
                    Published Ports
                  </h4>
                  {c.ports.length === 0 ? (
                    <p className="text-xs text-slate-500">No ports exposed.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {c.ports.map((p, idx) => (
                        <Badge key={idx} variant="default">
                          {p.publicPort ? `${p.ip ?? '0.0.0.0'}:${p.publicPort} → ` : ''}
                          {p.privatePort}/{p.protocol}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase text-slate-400">
                    Networks ({c.networkAttachments.length})
                  </h4>
                  <div className="space-y-2">
                    {c.networkAttachments.map((n) => (
                      <Link
                        key={n.networkName}
                        to={`/networks/${encodeURIComponent(n.networkId || n.networkName)}`}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs hover:border-cyan-400/50"
                      >
                        <span className="font-semibold text-cyan-300">{n.networkName}</span>
                        <span className="font-mono text-slate-300">
                          {n.ipAddress || 'no IP'}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Mounts & Labels */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Mounts ({c.mounts.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {c.mounts.length === 0 ? (
                  <p className="text-sm text-slate-500">No mounts configured.</p>
                ) : (
                  c.mounts.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <Badge variant="warning">{m.type}</Badge>
                        <span className="font-mono text-slate-400">
                          {m.rw ? 'rw' : 'ro'}
                        </span>
                      </div>
                      <div className="mt-2 font-mono text-slate-300">
                        {m.name || m.source} → <span className="text-sky-300">{m.destination}</span>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Labels ({Object.keys(c.labels).length})</CardTitle>
              </CardHeader>
              <CardContent className="max-h-64 space-y-1.5 overflow-y-auto">
                {Object.entries(c.labels).map(([k, v]) => (
                  <div
                    key={k}
                    className="flex flex-col rounded border border-slate-800 bg-slate-950/60 px-3 py-1.5 font-mono text-xs"
                  >
                    <span className="text-sky-300">{k}</span>
                    <span className="truncate text-slate-400">{v}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Logs Tab */}
        <TabsContent value="logs">
          <Card>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-sky-400" />
                <CardTitle>Container Logs</CardTitle>
                <Badge variant={liveTailEnabled ? 'success' : 'muted'}>
                  <Radio className="h-3 w-3" />
                  {liveTailEnabled ? 'Live Streaming' : 'Snapshot'}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-52">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Filter log lines..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>

                <select
                  aria-label="Filter log stream"
                  value={logStreamFilter}
                  onChange={(e) =>
                    setLogStreamFilter(e.target.value as 'all' | 'stdout' | 'stderr')
                  }
                  className="h-8 rounded-lg border border-sky-500/20 bg-slate-950 px-2.5 text-xs text-slate-200"
                >
                  <option value="all">stdout + stderr</option>
                  <option value="stdout">stdout only</option>
                  <option value="stderr">stderr only</option>
                </select>

                <select
                  aria-label="Bounded log window"
                  value={logTail}
                  onChange={(e) => setLogTail(Number(e.target.value))}
                  className="h-8 rounded-lg border border-sky-500/20 bg-slate-950 px-2.5 text-xs text-slate-200"
                >
                  <option value={100}>Last 100 lines</option>
                  <option value={200}>Last 200 lines</option>
                  <option value={500}>Last 500 lines</option>
                  <option value={1000}>Last 1000 lines</option>
                </select>

                <Button
                  type="button"
                  size="sm"
                  variant={liveTailEnabled ? 'warning' : 'default'}
                  onClick={() => setLiveTailEnabled((v) => !v)}
                >
                  {liveTailEnabled ? 'Stop Live Stream' : 'Start Live Stream'}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="max-h-[460px] overflow-y-auto bg-[#030712] p-4 font-mono text-xs leading-relaxed">
                {displayedLogs.length === 0 ? (
                  <div className="py-8 text-center text-slate-500">
                    {logsQuery.isLoading
                      ? 'Fetching container logs...'
                      : 'No log lines in the selected window.'}
                  </div>
                ) : (
                  displayedLogs.map((line) => (
                    <div key={line.id} className="flex gap-3 py-0.5 hover:bg-slate-900/60">
                      <span className="shrink-0 text-slate-600">
                        {line.timestamp
                          ? new Date(line.timestamp).toLocaleTimeString()
                          : '--:--:--'}
                      </span>
                      <span
                        className={
                          line.stream === 'stderr'
                            ? 'shrink-0 text-rose-400'
                            : 'shrink-0 text-sky-400'
                        }
                      >
                        [{line.stream}]
                      </span>
                      <span className="break-all text-slate-200">{line.message}</span>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
