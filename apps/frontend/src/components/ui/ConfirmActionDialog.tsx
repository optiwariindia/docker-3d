import * as React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { ContainerAction } from '@docker-universe/shared';
import { Button } from './Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './Dialog';

interface ConfirmActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action: ContainerAction | null;
  containerName: string;
  isLoading?: boolean;
  onConfirm: () => void;
}

const ACTION_COPY: Record<
  ContainerAction,
  { title: string; description: string; tone: 'destructive' | 'warning' | 'default' }
> = {
  start: {
    title: 'Start Container',
    description: 'This will start the container and allocate runtime resources.',
    tone: 'default',
  },
  stop: {
    title: 'Stop Container',
    description:
      'Stopping this container will terminate its running processes and may disrupt dependent services.',
    tone: 'destructive',
  },
  restart: {
    title: 'Restart Container',
    description:
      'Restarting will briefly interrupt active connections and re-initialize the container process.',
    tone: 'warning',
  },
  pause: {
    title: 'Pause Container',
    description:
      'Pausing freezes all processes inside the container (SIGSTOP via cgroups freezer).',
    tone: 'warning',
  },
  unpause: {
    title: 'Unpause Container',
    description: 'Resumes all frozen processes inside the container.',
    tone: 'default',
  },
};

export function ConfirmActionDialog({
  open,
  onOpenChange,
  action,
  containerName,
  isLoading = false,
  onConfirm,
}: ConfirmActionDialogProps): React.ReactElement | null {
  if (!action) return null;
  const copy = ACTION_COPY[action];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <DialogTitle>{copy.title}</DialogTitle>
          </div>
          <DialogDescription className="pt-2">
            Target container:{' '}
            <span className="font-mono font-semibold text-sky-300">{containerName}</span>
          </DialogDescription>
        </DialogHeader>
        <p className="mt-3 text-sm text-slate-300">{copy.description}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={copy.tone}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? 'Executing...' : `Confirm ${action}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
