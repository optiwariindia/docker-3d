import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Cpu, HardDrive, Info, Network, Server } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { HostMetrics } from '@docker-universe/shared';
import { formatBytes, formatPercent, formatUptime } from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { useRealtime } from '@/contexts/RealtimeContext';
import { apiRequest } from '@/lib/api';

interface HostHistoryPoint {
  timestamp: string;
  cpuUsagePercent: number;
  memoryUsagePercent: number;
  memoryUsedBytes: number;
}

export function HostMonitoringPage(): React.ReactElement {
  const { latestHostMetrics } = useRealtime();
  const [series, setSeries] = React.useState<HostHistoryPoint[]>([]);

  const hostQuery = useQuery({
    queryKey: ['host-metrics'],
    queryFn: () =>
      apiRequest<{ current: HostMetrics; history: HostHistoryPoint[] }>('/host/metrics?hours=1'),
  });

  React.useEffect(() => {
    if (hostQuery.data?.history) {
      setSeries(hostQuery.data.history);
    }
  }, [hostQuery.data?.history]);

  React.useEffect(() => {
    if (!latestHostMetrics) return;
    setSeries((prev) =>
      [
        ...prev,
        {
          timestamp: latestHostMetrics.timestamp,
          cpuUsagePercent: latestHostMetrics.cpuUsagePercent,
          memoryUsagePercent: latestHostMetrics.memoryUsagePercent,
          memoryUsedBytes: latestHostMetrics.memoryUsedBytes,
        },
      ].slice(-90),
    );
  }, [latestHostMetrics]);

  if (hostQuery.isLoading) {
    return <div className="py-12 text-center text-sm text-slate-400">Loading host metrics...</div>;
  }

  const m = latestHostMetrics ?? hostQuery.data?.current;
  if (!m) {
    return <Card className="p-6 text-sm text-rose-300">Unable to load host metrics.</Card>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Host System Monitoring</h1>
          <p className="text-sm text-slate-400">
            Host-level compute, memory, filesystem, and network interfaces for{' '}
            <span className="font-mono text-sky-300">{m.hostname}</span>.
          </p>
        </div>
        <Badge variant="default">Docker Engine {m.dockerVersion}</Badge>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/10 p-3.5 text-xs text-sky-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
        <span>{m.metricsSourceNote}</span>
      </div>

      {/* Host KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Host CPU ({m.cpuCores} cores)</span>
            <Cpu className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-sky-300">
            {formatPercent(m.cpuUsagePercent)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            Load avg: {m.loadAverage.join(' / ')}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Host Memory</span>
            <Server className="h-4 w-4 text-amber-300" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-amber-300">
            {formatPercent(m.memoryUsagePercent)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            Used: {formatBytes(m.memoryUsedBytes)} / Total: {formatBytes(m.memoryTotalBytes)}
          </div>
          <div className="mt-0.5 font-mono text-xs text-emerald-300">
            Available: {formatBytes(m.memoryAvailableBytes)}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Host Disk ({m.diskMountPath})</span>
            <HardDrive className="h-4 w-4 text-indigo-300" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">
            {formatPercent(m.diskUsagePercent)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            {formatBytes(m.diskUsedBytes)} / {formatBytes(m.diskTotalBytes)}
          </div>
        </Card>

        <Card className="p-5">
          <div className="text-xs text-slate-400">Host Uptime &amp; Engine</div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-300">
            {formatUptime(m.uptimeSeconds)}
          </div>
          <div className="mt-1 text-xs text-slate-300">{m.operatingSystem}</div>
          <div className="font-mono text-[11px] text-slate-400">
            Kernel {m.kernelVersion} • {m.architecture}
          </div>
        </Card>
      </div>

      {/* Live Host Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Host CPU Utilization (%)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="timestamp"
                  tickFormatter={(v) => new Date(String(v)).toLocaleTimeString()}
                  stroke="#64748b"
                  fontSize={11}
                />
                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0a1226',
                    border: '1px solid rgba(56,189,248,0.3)',
                    borderRadius: '8px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cpuUsagePercent"
                  stroke="#38bdf8"
                  fill="#0ea5e9"
                  fillOpacity={0.22}
                  name="Host CPU %"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Host Memory Utilization (%)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="timestamp"
                  tickFormatter={(v) => new Date(String(v)).toLocaleTimeString()}
                  stroke="#64748b"
                  fontSize={11}
                />
                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0a1226',
                    border: '1px solid rgba(250,204,21,0.3)',
                    borderRadius: '8px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="memoryUsagePercent"
                  stroke="#facc15"
                  fill="#eab308"
                  fillOpacity={0.2}
                  name="Host RAM %"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Host Network Interfaces */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Network className="h-4 w-4 text-cyan-400" />
            Host Network Interfaces ({m.networkInterfaces.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-2 pr-4">Interface</th>
                  <th className="py-2 pr-4">IPv4</th>
                  <th className="py-2 pr-4">IPv6</th>
                  <th className="py-2 pr-4">MAC</th>
                  <th className="py-2">Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {m.networkInterfaces.map((iface) => (
                  <tr key={iface.name}>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-cyan-300">
                      {iface.name}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-200">
                      {iface.ipv4.join(', ') || '—'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-400">
                      {iface.ipv6[0] || '—'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-400">{iface.mac}</td>
                    <td className="py-2.5">
                      <Badge variant={iface.internal ? 'muted' : 'default'}>
                        {iface.internal ? 'loopback' : 'external'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
