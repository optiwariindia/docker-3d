import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pause, Play, RotateCw, Square } from 'lucide-react';
import type { ContainerAction, ContainerState } from '@docker-universe/shared';
import { Button } from '@/components/ui/Button';
import { ConfirmActionDialog } from '@/components/ui/ConfirmActionDialog';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest, ApiError } from '@/lib/api';

const DISRUPTIVE = new Set<ContainerAction>(['stop', 'restart', 'pause']);

interface ContainerActionsToolbarProps {
  containerId: string;
  containerName: string;
  state: ContainerState;
  compact?: boolean;
  onActionSuccess?: () => void;
}

export function ContainerActionsToolbar({
  containerId,
  containerName,
  state,
  compact = false,
  onActionSuccess,
}: ContainerActionsToolbarProps): React.ReactElement {
  const { canManageContainers } = useAuth();
  const queryClient = useQueryClient();
  const [pendingAction, setPendingAction] = React.useState<ContainerAction | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (action: ContainerAction) => {
      await apiRequest(`/containers/${encodeURIComponent(containerId)}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setPendingAction(null);
      void queryClient.invalidateQueries({ queryKey: ['containers'] });
      void queryClient.invalidateQueries({ queryKey: ['container', containerId] });
      void queryClient.invalidateQueries({ queryKey: ['overview'] });
      onActionSuccess?.();
    },
    onError: (err) => {
      setPendingAction(null);
      setErrorMsg(err instanceof ApiError ? err.message : 'Action failed');
    },
  });

  const triggerAction = (action: ContainerAction) => {
    setErrorMsg(null);
    if (DISRUPTIVE.has(action)) {
      setPendingAction(action);
    } else {
      mutation.mutate(action);
    }
  };

  if (!canManageContainers) {
    return compact ? (
      <span className="text-xs text-slate-500">Read-only</span>
    ) : (
      <span className="rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-400">
        Viewer role: container control disabled
      </span>
    );
  }

  const isRunning = state === 'running';
  const isPaused = state === 'paused';
  const isStopped = state === 'exited' || state === 'dead' || state === 'created';

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {isStopped && (
          <Button
            type="button"
            size="sm"
            variant="default"
            disabled={mutation.isPending}
            onClick={() => triggerAction('start')}
            title="Start container"
          >
            <Play className="h-3.5 w-3.5" />
            {!compact && 'Start'}
          </Button>
        )}

        {isRunning && (
          <>
            <Button
              type="button"
              size="sm"
              variant="warning"
              disabled={mutation.isPending}
              onClick={() => triggerAction('restart')}
              title="Restart container"
            >
              <RotateCw className="h-3.5 w-3.5" />
              {!compact && 'Restart'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={mutation.isPending}
              onClick={() => triggerAction('pause')}
              title="Pause container"
            >
              <Pause className="h-3.5 w-3.5" />
              {!compact && 'Pause'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={mutation.isPending}
              onClick={() => triggerAction('stop')}
              title="Stop container"
            >
              <Square className="h-3.5 w-3.5" />
              {!compact && 'Stop'}
            </Button>
          </>
        )}

        {isPaused && (
          <>
            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={mutation.isPending}
              onClick={() => triggerAction('unpause')}
              title="Unpause container"
            >
              <Play className="h-3.5 w-3.5" />
              {!compact && 'Unpause'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={mutation.isPending}
              onClick={() => triggerAction('stop')}
              title="Stop container"
            >
              <Square className="h-3.5 w-3.5" />
              {!compact && 'Stop'}
            </Button>
          </>
        )}
      </div>

      {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}

      <ConfirmActionDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        action={pendingAction}
        containerName={containerName}
        isLoading={mutation.isPending}
        onConfirm={() => {
          if (pendingAction) mutation.mutate(pendingAction);
        }}
      />
    </div>
  );
}
