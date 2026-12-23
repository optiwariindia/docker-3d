import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import type { DockerEventItem } from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { useRealtime } from '@/contexts/RealtimeContext';
import { apiRequest } from '@/lib/api';

export function EventsPage(): React.ReactElement {
  const [typeFilter, setTypeFilter] = React.useState('all');
  const { recentEvents } = useRealtime();

  const eventsQuery = useQuery({
    queryKey: ['events', typeFilter],
    queryFn: () =>
      apiRequest<{ events: DockerEventItem[] }>(`/events?limit=150&type=${typeFilter}`),
  });

  const combined = React.useMemo(() => {
    const map = new Map<string, DockerEventItem>();
    for (const evt of recentEvents) {
      if (typeFilter === 'all' || evt.type === typeFilter) {
        map.set(evt.id, evt);
      }
    }
    for (const evt of eventsQuery.data?.events ?? []) {
      if (!map.has(evt.id)) map.set(evt.id, evt);
    }
    return Array.from(map.values()).sort(
      (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp),
    );
  }, [recentEvents, eventsQuery.data?.events, typeFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Docker Engine Events</h1>
          <p className="text-sm text-slate-400">
            Real-time container, network, volume, and daemon lifecycle events streamed via Socket.IO.
          </p>
        </div>

        <select
          aria-label="Filter event type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-9 rounded-lg border border-sky-500/20 bg-slate-950/70 px-3 text-sm text-slate-200"
        >
          <option value="all">All Event Types</option>
          <option value="container">Container</option>
          <option value="network">Network</option>
          <option value="volume">Volume</option>
          <option value="image">Image</option>
          <option value="daemon">Daemon</option>
        </select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-sky-500/15 bg-slate-950/50 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Actor ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {combined.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    <div className="flex flex-col items-center gap-2">
                      <Activity className="h-6 w-6 text-slate-600" />
                      <span>Waiting for Docker Engine lifecycle events...</span>
                    </div>
                  </td>
                </tr>
              ) : (
                combined.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-900/50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">
                      {new Date(evt.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="default">{evt.type}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-amber-300">{evt.action}</td>
                    <td className="px-4 py-3 font-medium text-white">{evt.actorName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">
                      {evt.actorId.slice(0, 12) || '—'}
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
