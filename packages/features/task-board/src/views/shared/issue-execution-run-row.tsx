import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ExecutionLogEntry } from '@batonai/ui/components';
import { CircleX, Clock, TaskCircleCheck } from '@batonai/ui/icons';
import { memo } from 'react';
import type { Agent, IssueTask } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';
import { formatElapsedDuration } from './issue-format';

const TRIGGER_KEY = {
  assign: 'triggerAssign',
  comment: 'triggerComment',
  status: 'triggerStatus',
  manual: 'triggerManual',
  rerun: 'triggerRerun',
} as const;
const STATUS_KEY = {
  running: 'runEntryRunning',
  preparing: 'runEntryRunning',
  completed: 'runEntrySucceeded',
  failed: 'runEntryFailed',
  cancelled: 'runEntryCancelled',
  queued: 'runEntryQueued',
} as const;

export const IssueExecutionRunRow = memo(function IssueExecutionRunRow({
  task,
  agent,
  runNumber,
  selected,
  onSelect,
}: {
  readonly task: IssueTask;
  readonly agent?: Agent;
  readonly runNumber?: number;
  readonly selected: boolean;
  readonly onSelect?: (id: string) => void;
}) {
  const t = useTranslator(taskBoardMessages);
  const select = usePersistCallback(() => onSelect?.(task.taskId));
  const running = task.status === 'running' || task.status === 'preparing';
  const duration = formatElapsedDuration(task.startedAt ?? task.queuedAt, task.endedAt);
  const StatusIcon =
    task.status === 'completed' ? TaskCircleCheck : task.status === 'failed' ? CircleX : Clock;
  return (
    <ExecutionLogEntry
      selected={selected}
      onSelect={select}
      title={t(TRIGGER_KEY[task.triggerKind])}
      meta={runNumber === undefined ? undefined : t(STATUS_KEY[task.status], { num: runNumber })}
      trailing={<span className={running ? 'text-link' : 'text-muted-foreground'}>{duration}</span>}
      icon={
        running ? (
          <AgentProviderIcon provider={agent?.provider} size={14} />
        ) : (
          <StatusIcon
            size={14}
            aria-hidden="true"
            className={
              task.status === 'completed' ? 'text-success-foreground' : 'text-muted-foreground'
            }
          />
        )
      }
    />
  );
});
