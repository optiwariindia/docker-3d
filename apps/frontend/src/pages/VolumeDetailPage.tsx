import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, HardDrive, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { VolumeDetail } from '@docker-universe/shared';
import { formatBytes } from '@docker-universe/shared';
import { ContainerStateBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { apiRequest } from '@/lib/api';

export function VolumeDetailPage(): React.ReactElement {
  const { name = '' } = useParams();

  const volQuery = useQuery({
    queryKey: ['volume', name],
    queryFn: () => apiRequest<VolumeDetail>(`/volumes/${encodeURIComponent(name)}`),
    enabled: Boolean(name),
  });

  if (volQuery.isLoading) {
    return <div className="py-12 text-center text-sm text-slate-400">Loading volume...</div>;
  }

  if (volQuery.isError || !volQuery.data) {
    return (
      <Card className="p-6 text-sm text-rose-300">
        Volume not found or unable to load volume details.
      </Card>
    );
  }

  const vol = volQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/volumes"
          className="mb-2 inline-flex items-center gap-1.5 text-xs text-sky-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Volumes
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <HardDrive className="h-6 w-6 text-amber-300" />
          <h1 className="text-2xl font-bold text-white">{vol.name}</h1>
          <Badge variant="warning">{vol.driver}</Badge>
          <Badge variant="success">
            <ShieldCheck className="h-3 w-3" /> Protected from auto-deletion
          </Badge>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Volume Metadata</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">Driver / Scope</span>
              <span className="font-mono text-slate-200">
                {vol.driver} / {vol.scope}
              </span>
            </div>
            <div className="border-b border-slate-800 pb-2">
              <div className="text-slate-400">Mountpoint</div>
              <div className="mt-1 break-all font-mono text-xs text-sky-300">
                {vol.mountpoint}
              </div>
            </div>
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">Reported Size</span>
              <span className="font-mono text-amber-300">
                {vol.usageBytes !== null ? formatBytes(vol.usageBytes) : 'Unavailable'}
              </span>
            </div>
            <p className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3 text-xs text-slate-300">
              {vol.usageNote}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Containers Mounting Volume ({vol.containers.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {vol.containers.length === 0 ? (
              <p className="text-sm text-slate-500">
                No containers currently mount this volume.
              </p>
            ) : (
              vol.containers.map((c) => (
                <Link
                  key={`${c.containerId}-${c.destination}`}
                  to={`/containers/${encodeURIComponent(c.containerId)}`}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs hover:border-sky-400/50"
                >
                  <div>
                    <div className="text-sm font-semibold text-sky-300">{c.containerName}</div>
                    <div className="mt-0.5 font-mono text-slate-400">
                      Mount path: {c.destination} ({c.rw ? 'rw' : 'ro'})
                    </div>
                  </div>
                  <ContainerStateBadge state={c.state} />
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
