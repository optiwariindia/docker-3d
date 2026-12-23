import * as React from 'react';
import { Link } from 'react-router-dom';
import { Box, Network as NetworkIcon, Server } from 'lucide-react';
import type { NetworkDetail } from '@docker-universe/shared';
import { ContainerStateBadge } from '@/components/common/StatusBadge';

export function NetworkTopologyView({
  network,
  hostName = 'Docker Host',
}: {
  network: NetworkDetail;
  hostName?: string;
}): React.ReactElement {
  const containers = network.containers;

  return (
    <div className="rounded-xl border border-sky-500/20 bg-slate-950/60 p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Interactive Topology: Docker Host → Network → Connected Containers
          </h3>
          <p className="text-xs text-slate-400">
            Driver: <span className="font-mono text-sky-300">{network.driver}</span>
            {network.subnet ? ` • Subnet: ${network.subnet}` : ''}
            {network.gateway ? ` • Gateway: ${network.gateway}` : ''}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center gap-6 lg:flex-row lg:items-stretch lg:justify-between">
        {/* Host Node */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-sky-500/35 bg-sky-500/10 px-6 py-5 lg:w-56">
          <Server className="h-7 w-7 text-sky-400" />
          <div className="mt-2 text-center text-sm font-semibold text-white">{hostName}</div>
          <div className="text-xs text-slate-400">Docker Engine</div>
        </div>

        {/* Connector 1 */}
        <div className="flex items-center justify-center">
          <div className="h-8 w-0.5 bg-gradient-to-b from-sky-400 to-cyan-400 lg:h-0.5 lg:w-12 lg:bg-gradient-to-r" />
        </div>

        {/* Network Hub Node */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-6 py-5 shadow-glow lg:w-64">
          <NetworkIcon className="h-7 w-7 text-cyan-300" />
          <div className="mt-2 text-center text-sm font-bold text-cyan-100">{network.name}</div>
          <div className="mt-1 font-mono text-xs text-cyan-300">{network.shortId}</div>
          <div className="mt-2 text-xs text-slate-300">
            {containers.length} connected container{containers.length === 1 ? '' : 's'}
          </div>
        </div>

        {/* Connector 2 */}
        <div className="flex items-center justify-center">
          <div className="h-8 w-0.5 bg-gradient-to-b from-cyan-400 to-amber-300 lg:h-0.5 lg:w-12 lg:bg-gradient-to-r" />
        </div>

        {/* Connected Containers */}
        <div className="flex-1 space-y-2.5">
          {containers.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">
              No containers currently attached to this network.
            </div>
          ) : (
            containers.map((c) => (
              <Link
                key={c.containerId}
                to={`/containers/${encodeURIComponent(c.containerId)}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/20 bg-slate-900/75 px-4 py-3 transition-all hover:border-sky-400/50 hover:bg-slate-900"
              >
                <div className="flex items-center gap-3">
                  <Box className="h-4 w-4 text-sky-400" />
                  <div>
                    <div className="text-sm font-medium text-white">{c.containerName}</div>
                    <div className="font-mono text-xs text-slate-400">
                      {c.ipv4Address || 'No IPv4'} {c.macAddress ? `• ${c.macAddress}` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {c.stackName && (
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-sky-300">
                      {c.stackName}
                    </span>
                  )}
                  <ContainerStateBadge state={c.state} />
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
