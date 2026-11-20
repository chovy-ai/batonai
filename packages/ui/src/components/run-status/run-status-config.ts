import { CircleCheck, CircleX, Clock, Square, TriangleAlert } from '../../icons';

export type RunState = 'queued' | 'running' | 'waiting' | 'completed' | 'failed' | 'stopped';

export interface RunStatusConfig {
  readonly label: string;
  readonly color: string;
  /** Null means the state renders a spinner instead of a static icon. */
  readonly icon: typeof Clock | null;
}

export const runStatusConfig: Record<RunState, RunStatusConfig> = {
  queued: { label: '排队中', color: 'text-muted-foreground', icon: Clock },
  running: { label: '运行中', color: 'text-muted-foreground', icon: null },
  waiting: { label: '等待你处理', color: 'text-warning-foreground', icon: TriangleAlert },
  completed: { label: '已完成', color: 'text-success-foreground', icon: CircleCheck },
  failed: { label: '失败', color: 'text-destructive', icon: CircleX },
  stopped: { label: '已停止', color: 'text-muted-foreground', icon: Square },
};
