import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ContainerSummary } from '@docker-universe/shared';
import { formatBytes, formatPercent, formatUptime } from '@docker-universe/shared';
import { ContainerStateBadge, HealthBadge } from '@/components/common/StatusBadge';
import { ContainerActionsToolbar } from '@/components/containers/ContainerActionsToolbar';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useRealtime } from '@/contexts/RealtimeContext';
import { apiRequest } from '@/lib/api';

export function ContainersPage(): React.ReactElement {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialState = searchParams.get('state') || 'all';
  const [search, setSearch] = React.useState('');
  const [stateFilter, setStateFilter] = React.useState(initialState);
  const { liveStats } = useRealtime();

  const containersQuery = useQuery({
    queryKey: ['containers', stateFilter, search, ''],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (stateFilter !== 'all') qs.set('state', stateFilter);
      if (search.trim()) qs.set('search', search.trim());
      return apiRequest<{ containers: ContainerSummary[] }>(`/containers?${qs.toString()}`);
    },
  });

  const containers = containersQuery.data?.containers ?? [];

  const handleStateChange = (next: string) => {
    setStateFilter(next);
    if (next === 'all') {
      searchParams.delete('state');
    } else {
      searchParams.set('state', next);
    }
    setSearchParams(searchParams, { replace: true });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Containers</h1>
          <p className="text-sm text-slate-400">
            Real-time resource telemetry and lifecycle controls across all discovered containers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, image..."
              className="pl-9"
            />
          </div>
          <select
            aria-label="Filter container state"
            value={stateFilter}
            onChange={(e) => handleStateChange(e.target.value)}
            className="h-9 rounded-lg border border-sky-500/20 bg-slate-950/70 px-3 text-sm text-slate-200 focus:outline-none"
          >
            <option value="all">All States</option>
            <option value="running">Running</option>
            <option value="stopped">Stopped</option>
            <option value="paused">Paused</option>
            <option value="unhealthy">Unhealthy</option>
          </select>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-sky-500/15 bg-slate-950/50 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Image</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Health</th>
                <th className="px-4 py-3">CPU</th>
                <th className="px-4 py-3">RAM</th>
                <th className="px-4 py-3">Network</th>
                <th className="px-4 py-3">Uptime / Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {containersQuery.isLoading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    Loading containers...
                  </td>
                </tr>
              ) : containers.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    No containers matched your filter criteria.
                  </td>
                </tr>
              ) : (
                containers.map((c) => {
                  const stats = liveStats[c.id] ?? c.stats;
                  return (
                    <tr key={c.id} className="hover:bg-slate-900/50">
                      <td className="px-4 py-3">
                        <Link
                          to={`/containers/${encodeURIComponent(c.id)}`}
                          className="font-semibold text-sky-300 hover:underline"
                        >
                          {c.name}
                        </Link>
                        {c.stackName && (
                          <div className="text-[11px] text-slate-400">
                            stack:{' '}
                            <Link
                              to={`/stacks/${encodeURIComponent(c.stackName)}`}
                              className="text-sky-400/80 hover:underline"
                            >
                              {c.stackName}
                            </Link>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-400">{c.shortId}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-300">
                        {c.image}:{c.imageTag}
                      </td>
                      <td className="px-4 py-3">
                        <ContainerStateBadge state={c.state} />
                      </td>
                      <td className="px-4 py-3">
                        <HealthBadge health={c.health} />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-sky-300">
                        {formatPercent(stats?.cpuPercent)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-amber-300">
                        {formatBytes(stats?.memoryUsageBytes)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">
                        {c.networks.length > 0 ? c.networks.join(', ') : 'none'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {c.uptimeSeconds !== null ? formatUptime(c.uptimeSeconds) : c.statusText}
                      </td>
                      <td className="px-4 py-3">
                        <ContainerActionsToolbar
                          containerId={c.id}
                          containerName={c.name}
                          state={c.state}
                          compact
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
