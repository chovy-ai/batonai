import { CircleCheck, CircleX, Clock, Square, TriangleAlert } from '../../icons';

export type RunStatusValue =
  | 'queued'
  | 'running'
  | 'pending'
  | 'completed'
  | 'failed'
  | 'interrupted';

export type RunStatusLabelKey =
  | 'runStatusQueued'
  | 'runStatusRunning'
  | 'runStatusPending'
  | 'runStatusCompleted'
  | 'runStatusFailed'
  | 'runStatusInterrupted';

export interface RunStatusConfig {
  readonly labelKey: RunStatusLabelKey;
  readonly color: string;
  /** Null means the status renders a spinner instead of a static icon. */
  readonly icon: typeof Clock | null;
}

export const runStatusConfig: Record<RunStatusValue, RunStatusConfig> = {
  queued: { labelKey: 'runStatusQueued', color: 'text-muted-foreground', icon: Clock },
  running: { labelKey: 'runStatusRunning', color: 'text-muted-foreground', icon: null },
  pending: { labelKey: 'runStatusPending', color: 'text-warning-foreground', icon: TriangleAlert },
  completed: {
    labelKey: 'runStatusCompleted',
    color: 'text-success-foreground',
    icon: CircleCheck,
  },
  failed: { labelKey: 'runStatusFailed', color: 'text-destructive', icon: CircleX },
  interrupted: { labelKey: 'runStatusInterrupted', color: 'text-muted-foreground', icon: Square },
};
