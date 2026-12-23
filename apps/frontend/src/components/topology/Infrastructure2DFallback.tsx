import * as React from 'react';
import { Link } from 'react-router-dom';
import { Box, HardDrive, Layers, Network, Server } from 'lucide-react';
import type { InfrastructureGraph, TopologyNode } from '@docker-universe/shared';
import { formatBytes, formatPercent } from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';

interface Infrastructure2DFallbackProps {
  graph: InfrastructureGraph;
}

function getNodeRoute(node: TopologyNode): string | null {
  switch (node.kind) {
    case 'stack':
      return `/stacks/${encodeURIComponent(node.resourceId)}`;
    case 'container':
      return `/containers/${encodeURIComponent(node.resourceId)}`;
    case 'network':
      return `/networks/${encodeURIComponent(node.resourceId)}`;
    case 'volume':
      return `/volumes/${encodeURIComponent(node.resourceId)}`;
    default:
      return null;
  }
}

export function Infrastructure2DFallback({
  graph,
}: Infrastructure2DFallbackProps): React.ReactElement {
  const host = graph.nodes.find((n) => n.kind === 'host');
  const stacks = graph.nodes.filter((n) => n.kind === 'stack');
  const containers = graph.nodes.filter((n) => n.kind === 'container');
  const networks = graph.nodes.filter((n) => n.kind === 'network');
  const volumes = graph.nodes.filter((n) => n.kind === 'volume');
  const unassigned = containers.filter((c) => !c.stackName);

  return (
    <div className="space-y-5 rounded-xl border border-sky-500/20 bg-slate-950/60 p-5">
      {/* Host Header */}
      {host && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3">
          <div className="flex items-center gap-3">
            <Server className="h-5 w-5 text-sky-400" />
            <div>
              <div className="text-sm font-semibold text-white">{host.label}</div>
              <div className="text-xs text-slate-400">{host.subtitle}</div>
            </div>
          </div>
          <Badge variant="success">Central Docker Host</Badge>
        </div>
      )}

      {/* Compose Stacks */}
      <div className="space-y-3">
        <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
          <Layers className="h-4 w-4" />
          Compose Stacks ({stacks.length})
        </h4>
        {stacks.length === 0 ? (
          <p className="text-sm text-slate-400">No Compose projects discovered.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {stacks.map((stack) => {
              const stackContainers = containers.filter((c) => c.stackName === stack.resourceId);
              return (
                <div
                  key={stack.id}
                  className="rounded-lg border border-sky-500/20 bg-slate-900/70 p-4"
                >
                  <div className="flex items-center justify-between">
                    <Link
                      to={getNodeRoute(stack) || '/stacks'}
                      className="text-sm font-semibold text-sky-300 hover:underline"
                    >
                      {stack.label}
                    </Link>
                    <Badge
                      variant={
                        stack.status === 'healthy'
                          ? 'success'
                          : stack.status === 'unhealthy'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {stack.subtitle}
                    </Badge>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    {stackContainers.map((c) => (
                      <Link
                        key={c.id}
                        to={getNodeRoute(c) || '/containers'}
                        className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs hover:border-sky-500/40"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <Box className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                          <span className="truncate font-medium text-slate-200">{c.label}</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-slate-400">
                          <span>CPU {formatPercent(c.cpuPercent)}</span>
                          <span>{formatBytes(c.memoryUsageBytes)}</span>
                          <span
                            className={
                              c.status === 'running' ? 'text-emerald-400' : 'text-rose-400'
                            }
                          >
                            {c.status}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Unassigned Containers */}
      {unassigned.length > 0 && (
        <div className="space-y-2">
          <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <Box className="h-4 w-4" />
            Unassigned Containers ({unassigned.length})
          </h4>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {unassigned.map((c) => (
              <Link
                key={c.id}
                to={getNodeRoute(c) || '/containers'}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs hover:border-amber-400/40"
              >
                <span className="truncate font-medium text-slate-200">{c.label}</span>
                <span className={c.status === 'running' ? 'text-emerald-400' : 'text-slate-400'}>
                  {c.status}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Networks & Volumes */}
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
            <Network className="h-4 w-4" />
            Networks ({networks.length})
          </h4>
          <div className="flex flex-wrap gap-2">
            {networks.map((n) => (
              <Link
                key={n.id}
                to={getNodeRoute(n) || '/networks'}
                className="rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-200 hover:border-cyan-400/60"
              >
                {n.label} ({n.containerCount ?? 0})
              </Link>
            ))}
          </div>
        </div>

        <div>
          <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
            <HardDrive className="h-4 w-4" />
            Volumes ({volumes.length})
          </h4>
          <div className="flex flex-wrap gap-2">
            {volumes.map((v) => (
              <Link
                key={v.id}
                to={getNodeRoute(v) || '/volumes'}
                className="rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-3 py-1.5 text-xs text-indigo-200 hover:border-indigo-400/60"
              >
                {v.label} ({v.containerCount ?? 0})
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
