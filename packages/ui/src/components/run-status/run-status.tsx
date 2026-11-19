import { memo } from 'react';
import { CircleCheck, CircleX, Clock, Square, TriangleAlert } from '../../icons';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';

export type RunState = 'queued' | 'running' | 'waiting' | 'completed' | 'failed' | 'stopped';

interface RunStatusConfig {
  label: string;
  color: string;
  icon: typeof Clock | null;
}

const runStatusConfig: Record<RunState, RunStatusConfig> = {
  queued: { label: '排队中', color: 'text-muted-foreground', icon: Clock },
  running: { label: '运行中', color: 'text-muted-foreground', icon: null },
  waiting: { label: '等待你处理', color: 'text-warning-foreground', icon: TriangleAlert },
  completed: { label: '已完成', color: 'text-success-foreground', icon: CircleCheck },
  failed: { label: '失败', color: 'text-destructive', icon: CircleX },
  stopped: { label: '已停止', color: 'text-muted-foreground', icon: Square },
};

interface RunStatusProps {
  state: RunState;
}

/** Shared status label, color, and icon for agent runs across lists, details, and logs. */
export const RunStatus = memo(function RunStatus({ state }: RunStatusProps) {
  const { label, color, icon: Icon } = runStatusConfig[state];
  return (
    <span
      data-slot="run-status"
      data-state={state}
      className={cn('inline-flex items-center gap-1.5 text-label whitespace-nowrap', color)}
    >
      {Icon ? <Icon size={12} aria-hidden="true" /> : <Spinner size="sm" />}
      {label}
    </span>
  );
});
