import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Lock, Network, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { NetworkSummary } from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { apiRequest } from '@/lib/api';

export function NetworksPage(): React.ReactElement {
  const [search, setSearch] = React.useState('');
  const [driverFilter, setDriverFilter] = React.useState('all');

  const networksQuery = useQuery({
    queryKey: ['networks'],
    queryFn: () => apiRequest<{ networks: NetworkSummary[]; readOnly: boolean }>('/networks'),
  });

  const networks = networksQuery.data?.networks ?? [];
  const drivers = Array.from(new Set(networks.map((n) => n.driver))).sort();

  const filtered = networks.filter((n) => {
    if (driverFilter !== 'all' && n.driver !== driverFilter) return false;
    if (
      search.trim() &&
      !n.name.toLowerCase().includes(search.toLowerCase()) &&
      !(n.subnet ?? '').includes(search)
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-white">Docker Networks</h1>
            <Badge variant="default">
              <Lock className="h-3 w-3" /> Read-Only Discovery (v1)
            </Badge>
          </div>
          <p className="text-sm text-slate-400">
            Inspect virtual bridges, IPAM subnets, gateways, and attached containers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter network or subnet..."
              className="pl-9"
            />
          </div>
          <select
            aria-label="Filter by network driver"
            value={driverFilter}
            onChange={(e) => setDriverFilter(e.target.value)}
            className="h-9 rounded-lg border border-sky-500/20 bg-slate-950/70 px-3 text-sm text-slate-200"
          >
            <option value="all">All Drivers</option>
            {drivers.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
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
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Subnet</th>
                <th className="px-4 py-3">Gateway</th>
                <th className="px-4 py-3">Internal</th>
                <th className="px-4 py-3">Containers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {networksQuery.isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Discovering Docker networks...
                  </td>
                </tr>
              ) : (
                filtered.map((net) => (
                  <tr key={net.id} className="hover:bg-slate-900/50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/networks/${encodeURIComponent(net.id)}`}
                        className="inline-flex items-center gap-2 font-semibold text-cyan-300 hover:underline"
                      >
                        <Network className="h-4 w-4" />
                        {net.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">{net.shortId}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-200">{net.driver}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">{net.scope}</td>
                    <td className="px-4 py-3 font-mono text-xs text-sky-300">
                      {net.subnet ?? '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {net.gateway ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={net.internal ? 'warning' : 'muted'}>
                        {net.internal ? 'internal' : 'external'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-amber-300">
                      {net.connectedContainersCount}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
