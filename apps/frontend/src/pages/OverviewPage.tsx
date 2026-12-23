import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Box, Cpu, Layers, Table2 } from 'lucide-react';
import type { OverviewSummary } from '@docker-universe/shared';
import { formatBytes, formatPercent, formatUptime } from '@docker-universe/shared';
import { SummaryCards } from '@/components/dashboard/SummaryCards';
import { Infrastructure2DFallback } from '@/components/topology/Infrastructure2DFallback';
import { InfrastructureScene } from '@/components/topology/InfrastructureScene';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { useRealtime } from '@/contexts/RealtimeContext';
import { apiRequest } from '@/lib/api';

export function OverviewPage(): React.ReactElement {
  const { selectedHostId, latestHostMetrics } = useRealtime();
  const [viewMode, setViewMode] = React.useState<'3d' | '2d'>('3d');

  const overviewQuery = useQuery({
    queryKey: ['overview', selectedHostId],
    queryFn: () => apiRequest<OverviewSummary>('/overview'),
  });

  if (overviewQuery.isLoading) {
    return (
      <div className="flex h-96 items-center justify-center text-sm text-slate-400">
        Discovering Docker Engine infrastructure...
      </div>
    );
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <Card className="border-rose-500/30 p-6">
        <p className="text-sm text-rose-300">
          Failed to load Docker overview:{' '}
          {overviewQuery.error instanceof Error ? overviewQuery.error.message : 'Unknown error'}
        </p>
      </Card>
    );
  }

  const data = overviewQuery.data;
  const hostMetrics = latestHostMetrics ?? data.hostMetrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Infrastructure Universe
          </h1>
          <p className="text-sm text-slate-400">
            Live topology discovered from{' '}
            <span className="font-mono text-sky-300">{data.host.name}</span> (Docker{' '}
            {data.host.dockerVersion})
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-sky-500/20 bg-slate-900/70 p-1">
          <Button
            type="button"
            size="sm"
            variant={viewMode === '3d' ? 'default' : 'ghost'}
            onClick={() => setViewMode('3d')}
          >
            <Box className="h-3.5 w-3.5" />
            3D View
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewMode === '2d' ? 'default' : 'ghost'}
            onClick={() => setViewMode('2d')}
          >
            <Table2 className="h-3.5 w-3.5" />
            2D Table Fallback
          </Button>
        </div>
      </div>

      <SummaryCards counts={data.counts} />

      {/* 3D Topology or 2D Accessible Fallback */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between border-b border-sky-500/15 pb-3">
          <div>
            <CardTitle>Live Docker Topology</CardTitle>
            <p className="text-xs text-slate-400">
              Click any stack, container, network, or volume node to inspect its details.
            </p>
          </div>
          <Badge variant="default">
            {data.graph.nodes.length} nodes • {data.graph.edges.length} links
          </Badge>
        </CardHeader>
        <CardContent className="p-3">
          {viewMode === '3d' ? (
            <InfrastructureScene graph={data.graph} />
          ) : (
            <Infrastructure2DFallback graph={data.graph} />
          )}
        </CardContent>
      </Card>

      {/* Bottom Row: Host Summary + Compose Stacks Quick Grid */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-sky-400" />
              Host Resource Pulse
            </CardTitle>
            <Link to="/host" className="text-xs text-sky-400 hover:underline">
              Details →
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-slate-400">Host CPU ({hostMetrics.cpuCores} cores)</span>
                <span className="font-mono text-sky-300">
                  {formatPercent(hostMetrics.cpuUsagePercent)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all"
                  style={{ width: `${Math.min(100, hostMetrics.cpuUsagePercent)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-slate-400">
                  Host RAM ({formatBytes(hostMetrics.memoryUsedBytes)} /{' '}
                  {formatBytes(hostMetrics.memoryTotalBytes)})
                </span>
                <span className="font-mono text-amber-300">
                  {formatPercent(hostMetrics.memoryUsagePercent)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all"
                  style={{ width: `${Math.min(100, hostMetrics.memoryUsagePercent)}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-slate-800 pt-3 text-xs">
              <div>
                <div className="text-slate-500">Host Uptime</div>
                <div className="font-mono text-slate-200">
                  {formatUptime(hostMetrics.uptimeSeconds)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Host Disk ({hostMetrics.diskMountPath})</div>
                <div className="font-mono text-slate-200">
                  {formatPercent(hostMetrics.diskUsagePercent)} used
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-400" />
              Discovered Compose Stacks &amp; Unassigned
            </CardTitle>
            <Link to="/stacks" className="text-xs text-sky-400 hover:underline">
              All stacks →
            </Link>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2">
              {data.stacks.map((stack) => (
                <Link
                  key={stack.name}
                  to={`/stacks/${encodeURIComponent(stack.name)}`}
                  className="rounded-lg border border-sky-500/20 bg-slate-950/60 p-3.5 transition-all hover:border-sky-400/50"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{stack.name}</span>
                    <Badge variant={stack.unhealthyCount > 0 ? 'danger' : 'success'}>
                      {stack.runningCount}/{stack.containerCount} up
                    </Badge>
                  </div>
                  <div className="mt-2 flex items-center justify-between font-mono text-xs text-slate-400">
                    <span>CPU: {formatPercent(stack.cpuPercent)}</span>
                    <span>RAM: {formatBytes(stack.memoryUsageBytes)}</span>
                  </div>
                </Link>
              ))}

              {data.unassignedContainers.length > 0 && (
                <Link
                  to="/stacks"
                  className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-3.5 transition-all hover:border-amber-400/60"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-200">Unassigned Containers</span>
                    <Badge variant="warning">{data.unassignedContainers.length} standalone</Badge>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">
                    Containers running outside Compose projects.
                  </p>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
