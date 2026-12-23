import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { HardDrive, Search, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { VolumeSummary } from '@docker-universe/shared';
import { formatBytes } from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { apiRequest } from '@/lib/api';

export function VolumesPage(): React.ReactElement {
  const [search, setSearch] = React.useState('');

  const volumesQuery = useQuery({
    queryKey: ['volumes'],
    queryFn: () =>
      apiRequest<{ volumes: VolumeSummary[]; autoDeleteDisabled: boolean }>('/volumes'),
  });

  const volumes = (volumesQuery.data?.volumes ?? []).filter((v) =>
    search.trim() ? v.name.toLowerCase().includes(search.toLowerCase()) : true,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-white">Docker Volumes</h1>
            <Badge variant="warning">
              <ShieldAlert className="h-3 w-3" /> Auto-Prune Safeguard Active
            </Badge>
          </div>
          <p className="text-sm text-slate-400">
            Persistent storage volumes discovered from Docker Engine. Volumes are never deleted
            automatically.
          </p>
        </div>

        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter volume name..."
            className="pl-9"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-sky-500/15 bg-slate-950/50 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Volume Name</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Mountpoint</th>
                <th className="px-4 py-3">Attached Containers</th>
                <th className="px-4 py-3">Usage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {volumesQuery.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Discovering Docker volumes...
                  </td>
                </tr>
              ) : volumes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No volumes found.
                  </td>
                </tr>
              ) : (
                volumes.map((vol) => (
                  <tr key={vol.name} className="hover:bg-slate-900/50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/volumes/${encodeURIComponent(vol.name)}`}
                        className="inline-flex items-center gap-2 font-semibold text-amber-200 hover:underline"
                      >
                        <HardDrive className="h-4 w-4 text-amber-300" />
                        {vol.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">{vol.driver}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">{vol.scope}</td>
                    <td className="max-w-xs truncate px-4 py-3 font-mono text-xs text-slate-400">
                      {vol.mountpoint}
                    </td>
                    <td className="px-4 py-3">
                      {vol.associatedContainerNames.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {vol.associatedContainerNames.map((name) => (
                            <Badge key={name} variant="default">
                              {name}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <Badge variant="muted">unused</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {vol.usageBytes !== null ? formatBytes(vol.usageBytes) : 'N/A'}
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
