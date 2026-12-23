import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Box, Layers, LayoutGrid, Search, Server } from 'lucide-react';
import type {
  ContainerSummary,
  NetworkSummary,
  StackSummary,
  VolumeSummary,
} from '@docker-universe/shared';
import { formatBytes, formatPercent } from '@docker-universe/shared';
import { ContainerStateBadge, HealthBadge } from '@/components/common/StatusBadge';
import { StackRackScene } from '@/components/stacks/StackRackScene';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { apiRequest } from '@/lib/api';

export function StacksPage(): React.ReactElement {
  const [search, setSearch] = React.useState('');
  const [healthFilter, setHealthFilter] = React.useState<'all' | 'healthy' | 'issues'>('all');
  const [viewMode, setViewMode] = React.useState<'3d' | 'cards'>('3d');

  const stacksQuery = useQuery({
    queryKey: ['stacks'],
    queryFn: () =>
      apiRequest<{ stacks: StackSummary[]; unassignedContainers: ContainerSummary[] }>('/stacks'),
    refetchInterval: 10_000,
  });

  const containersQuery = useQuery({
    queryKey: ['containers', 'all', '', ''],
    queryFn: () => apiRequest<{ containers: ContainerSummary[] }>('/containers'),
    refetchInterval: 10_000,
  });

  const networksQuery = useQuery({
    queryKey: ['networks'],
    queryFn: () => apiRequest<{ networks: NetworkSummary[]; readOnly: boolean }>('/networks'),
    refetchInterval: 30_000,
  });

  const volumesQuery = useQuery({
    queryKey: ['volumes'],
    queryFn: () =>
      apiRequest<{ volumes: VolumeSummary[]; autoDeleteDisabled: boolean }>('/volumes'),
    refetchInterval: 30_000,
  });

  const filteredStacks = React.useMemo(() => {
    const list = stacksQuery.data?.stacks ?? [];
    return list.filter((stack) => {
      if (search && !stack.name.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      if (healthFilter === 'healthy') {
        return stack.unhealthyCount === 0 && stack.stoppedCount === 0;
      }
      if (healthFilter === 'issues') {
        return stack.unhealthyCount > 0 || stack.stoppedCount > 0;
      }
      return true;
    });
  }, [stacksQuery.data?.stacks, search, healthFilter]);

  const unassigned = React.useMemo(() => {
    const list = stacksQuery.data?.unassignedContainers ?? [];
    if (!search) return list;
    const q = search.toLowerCase();
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || c.image.toLowerCase().includes(q),
    );
  }, [stacksQuery.data?.unassignedContainers, search]);

  const allContainers = containersQuery.data?.containers ?? [];
  const allNetworks = networksQuery.data?.networks ?? [];
  const allVolumes = volumesQuery.data?.volumes ?? [];

  const cardViewContent = (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredStacks.map((stack) => (
          <Link
            key={stack.name}
            to={`/stacks/${encodeURIComponent(stack.name)}`}
            className="glass-card-hover block p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">{stack.name}</h3>
                  <p className="text-xs text-slate-400">
                    {stack.containerCount} container{stack.containerCount === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              {stack.unhealthyCount > 0 ? (
                <Badge variant="danger">{stack.unhealthyCount} unhealthy</Badge>
              ) : stack.stoppedCount > 0 ? (
                <Badge variant="warning">{stack.stoppedCount} stopped</Badge>
              ) : (
                <Badge variant="success">healthy</Badge>
              )}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-center">
              <div>
                <div className="text-[11px] text-slate-400">Running</div>
                <div className="font-mono text-sm font-semibold text-emerald-400">
                  {stack.runningCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">CPU</div>
                <div className="font-mono text-sm font-semibold text-sky-300">
                  {formatPercent(stack.cpuPercent)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">RAM</div>
                <div className="font-mono text-sm font-semibold text-amber-300">
                  {formatBytes(stack.memoryUsageBytes)}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-slate-400">
              <span>Networks: {stack.networks.length}</span>
              <span>•</span>
              <span>Volumes: {stack.volumes.length}</span>
            </div>
          </Link>
        ))}
      </div>

      {filteredStacks.length === 0 && (
        <Card className="p-8 text-center text-sm text-slate-400">
          No Compose stacks matched your filter.
        </Card>
      )}

      {/* Unassigned Containers Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-amber-200">
              <Box className="h-4 w-4 text-amber-300" />
              Unassigned Containers ({unassigned.length})
            </CardTitle>
            <p className="text-xs text-slate-400">
              Standalone containers discovered without a Compose project label.
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {unassigned.length === 0 ? (
            <p className="text-sm text-slate-500">No unassigned containers found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                    <th className="py-2.5 pr-4">Name</th>
                    <th className="py-2.5 pr-4">Image</th>
                    <th className="py-2.5 pr-4">State</th>
                    <th className="py-2.5 pr-4">Health</th>
                    <th className="py-2.5 pr-4">CPU</th>
                    <th className="py-2.5">RAM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {unassigned.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-900/50">
                      <td className="py-2.5 pr-4 font-medium">
                        <Link
                          to={`/containers/${encodeURIComponent(c.id)}`}
                          className="text-sky-300 hover:underline"
                        >
                          {c.name}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-300">
                        {c.image}:{c.imageTag}
                      </td>
                      <td className="py-2.5 pr-4">
                        <ContainerStateBadge state={c.state} />
                      </td>
                      <td className="py-2.5 pr-4">
                        <HealthBadge health={c.health} />
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs text-sky-300">
                        {formatPercent(c.stats?.cpuPercent)}
                      </td>
                      <td className="py-2.5 font-mono text-xs text-amber-300">
                        {formatBytes(c.stats?.memoryUsageBytes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Docker Compose Stacks</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter stacks or standalone..."
              className="pl-9"
            />
          </div>
          <select
            aria-label="Filter stack health"
            value={healthFilter}
            onChange={(e) => setHealthFilter(e.target.value as 'all' | 'healthy' | 'issues')}
            className="h-9 rounded-lg border border-sky-500/20 bg-slate-950/70 px-3 text-sm text-slate-200 focus:outline-none"
          >
            <option value="all">All Stacks</option>
            <option value="healthy">Fully Healthy</option>
            <option value="issues">Degraded / Stopped</option>
          </select>

          <div className="flex items-center gap-1 rounded-lg border border-sky-500/20 bg-slate-900/70 p-1">
            <Button
              type="button"
              size="sm"
              variant={viewMode === '3d' ? 'default' : 'ghost'}
              onClick={() => setViewMode('3d')}
            >
              <Server className="h-3.5 w-3.5" />
              3D Rack View
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'cards' ? 'default' : 'ghost'}
              onClick={() => setViewMode('cards')}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Card View
            </Button>
          </div>
        </div>
      </div>

      {stacksQuery.isLoading ? (
        <div className="py-12 text-center text-sm text-slate-400">Loading Compose stacks...</div>
      ) : viewMode === '3d' ? (
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-sky-500/15 pb-3">
            <div>
              <CardTitle>Interactive Docker Compose Stacks</CardTitle>
              <p className="text-xs text-slate-400">
                Live metrics of your server stack.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="default">{filteredStacks.length} Stacks</Badge>
              <Badge variant="muted">{allNetworks.length} Networks</Badge>
              <Badge variant="warning">{allVolumes.length} Volumes</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-3">
            <StackRackScene
              stacks={filteredStacks}
              containers={allContainers}
              unassignedContainers={unassigned}
              networks={allNetworks}
              volumes={allVolumes}
              fallback={cardViewContent}
            />
          </CardContent>
        </Card>
      ) : (
        cardViewContent
      )}
    </div>
  );
}
