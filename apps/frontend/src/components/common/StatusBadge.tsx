import * as React from 'react';
import type { ContainerHealthStatus, ContainerState } from '@docker-universe/shared';
import { Badge } from '@/components/ui/Badge';

export function ContainerStateBadge({ state }: { state: ContainerState }): React.ReactElement {
  switch (state) {
    case 'running':
      return (
        <Badge variant="success">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          running
        </Badge>
      );
    case 'paused':
    case 'restarting':
      return (
        <Badge variant="warning">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          {state}
        </Badge>
      );
    case 'exited':
    case 'dead':
      return <Badge variant="danger">{state}</Badge>;
    default:
      return <Badge variant="muted">{state}</Badge>;
  }
}

export function HealthBadge({ health }: { health: ContainerHealthStatus }): React.ReactElement {
  switch (health) {
    case 'healthy':
      return <Badge variant="success">healthy</Badge>;
    case 'unhealthy':
      return <Badge variant="danger">unhealthy</Badge>;
    case 'starting':
      return <Badge variant="warning">starting</Badge>;
    default:
      return <Badge variant="muted">no check</Badge>;
  }
}
