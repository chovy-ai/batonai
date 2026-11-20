import { CircleCheck, CircleX, Clock, Square, TriangleAlert } from '../../icons';

export type RunStatusValue =
  | 'queued'
  | 'running'
  | 'pending'
  | 'completed'
  | 'failed'
  | 'interrupted';

export interface RunStatusConfig {
  readonly label: string;
  readonly color: string;
  /** Null means the status renders a spinner instead of a static icon. */
  readonly icon: typeof Clock | null;
}

export const runStatusConfig: Record<RunStatusValue, RunStatusConfig> = {
  queued: { label: '排队中', color: 'text-muted-foreground', icon: Clock },
  running: { label: '运行中', color: 'text-muted-foreground', icon: null },
  pending: { label: '等待你处理', color: 'text-warning-foreground', icon: TriangleAlert },
  completed: { label: '已完成', color: 'text-success-foreground', icon: CircleCheck },
  failed: { label: '失败', color: 'text-destructive', icon: CircleX },
  interrupted: { label: '已停止', color: 'text-muted-foreground', icon: Square },
};
