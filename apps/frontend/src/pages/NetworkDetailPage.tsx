import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Lock, Network } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { NetworkDetail } from '@docker-universe/shared';
import { NetworkTopologyView } from '@/components/topology/NetworkTopologyView';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { apiRequest } from '@/lib/api';

export function NetworkDetailPage(): React.ReactElement {
  const { id = '' } = useParams();

  const netQuery = useQuery({
    queryKey: ['network', id],
    queryFn: () => apiRequest<NetworkDetail>(`/networks/${encodeURIComponent(id)}`),
    enabled: Boolean(id),
  });

  if (netQuery.isLoading) {
    return <div className="py-12 text-center text-sm text-slate-400">Loading network...</div>;
  }

  if (netQuery.isError || !netQuery.data) {
    return (
      <Card className="p-6 text-sm text-rose-300">
        Network not found or unable to load network topology.
      </Card>
    );
  }

  const net = netQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/networks"
          className="mb-2 inline-flex items-center gap-1.5 text-xs text-sky-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Networks
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <Network className="h-6 w-6 text-cyan-400" />
          <h1 className="text-2xl font-bold text-white">{net.name}</h1>
          <Badge variant={net.internal ? 'warning' : 'default'}>
            {net.internal ? 'internal' : net.driver}
          </Badge>
          <Badge variant="muted">
            <Lock className="h-3 w-3" /> Read-only
          </Badge>
        </div>
        <p className="mt-1 font-mono text-xs text-slate-400">ID: {net.id}</p>
      </div>

      <NetworkTopologyView network={net} />

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>IPAM Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">IPAM Driver</span>
              <span className="font-mono text-sky-300">{net.ipamDriver}</span>
            </div>
            {net.ipamConfigs.length === 0 ? (
              <p className="text-xs text-slate-500">No explicit IPAM subnets configured.</p>
            ) : (
              net.ipamConfigs.map((cfg, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 font-mono text-xs"
                >
                  <div>Subnet: {cfg.subnet ?? '—'}</div>
                  <div>Gateway: {cfg.gateway ?? '—'}</div>
                  {cfg.ipRange && <div>IP Range: {cfg.ipRange}</div>}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Network Flags &amp; Metadata</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">Scope</span>
              <span className="font-mono text-slate-200">{net.scope}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">Internal</span>
              <span className="font-mono text-slate-200">{String(net.internal)}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">Attachable</span>
              <span className="font-mono text-slate-200">{String(net.attachable)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">IPv6 Enabled</span>
              <span className="font-mono text-slate-200">{String(net.enableIPv6)}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
