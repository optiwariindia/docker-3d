import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Box,
  Disc,
  HardDrive,
  Layers,
  Network,
  PauseCircle,
  PlayCircle,
} from 'lucide-react';
import type { OverviewSummary } from '@docker-universe/shared';
import { cn } from '@/lib/utils';

interface SummaryCardsProps {
  counts: OverviewSummary['counts'];
}

export function SummaryCards({ counts }: SummaryCardsProps): React.ReactElement {
  const navigate = useNavigate();

  const cards = [
    {
      label: 'Total Stacks',
      value: counts.totalStacks,
      icon: Layers,
      accent: 'text-sky-400 border-sky-500/25',
      onClick: () => navigate('/stacks'),
    },
    {
      label: 'Running Containers',
      value: counts.runningContainers,
      icon: PlayCircle,
      accent: 'text-emerald-400 border-emerald-500/25',
      onClick: () => navigate('/containers?state=running'),
    },
    {
      label: 'Stopped Containers',
      value: counts.stoppedContainers,
      icon: PauseCircle,
      accent: 'text-slate-300 border-slate-600/40',
      onClick: () => navigate('/containers?state=stopped'),
    },
    {
      label: 'Unhealthy Containers',
      value: counts.unhealthyContainers,
      icon: AlertTriangle,
      accent:
        counts.unhealthyContainers > 0
          ? 'text-amber-300 border-amber-400/50 shadow-amberGlow'
          : 'text-amber-300/70 border-sky-500/20',
      onClick: () => navigate('/containers?state=unhealthy'),
    },
    {
      label: 'Total Networks',
      value: counts.totalNetworks,
      icon: Network,
      accent: 'text-cyan-400 border-cyan-500/25',
      onClick: () => navigate('/networks'),
    },
    {
      label: 'Total Volumes',
      value: counts.totalVolumes,
      icon: HardDrive,
      accent: 'text-indigo-300 border-indigo-500/25',
      onClick: () => navigate('/volumes'),
    },
    {
      label: 'Total Images',
      value: counts.totalImages,
      icon: Disc,
      accent: 'text-amber-300 border-amber-400/25',
      onClick: () => navigate('/images'),
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className={cn(
              'glass-card-hover group flex flex-col justify-between p-4 text-left',
              card.accent,
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400 group-hover:text-slate-200">
                {card.label}
              </span>
              <Icon className="h-4 w-4 opacity-80 transition-transform group-hover:scale-110" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="font-mono text-2xl font-bold text-white">{card.value}</span>
              <Box className="h-3 w-3 text-sky-500/40 opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
          </button>
        );
      })}
    </div>
  );
}
