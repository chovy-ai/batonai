import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { CircleX, Clock, LoaderCircle, TaskCircleCheck } from '@batonai/ui/icons';
import { type MouseEvent, memo } from 'react';
import type {
  Agent,
  IssueTask,
  IssueTaskStatus,
  IssueTaskTriggerKind,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';
import { formatElapsedDuration } from './issue-format';

export interface IssueExecutionRunsListProps {
  readonly tasks: readonly IssueTask[];
  readonly agents: readonly Agent[];
  readonly selectedTaskId?: string;
  readonly onSelectTask?: (taskId: string) => void;
}

const RUN_STATUS_KEY = {
  running: 'runEntryRunning',
  preparing: 'runEntryRunning',
  completed: 'runEntrySucceeded',
  failed: 'runEntryFailed',
  cancelled: 'runEntryCancelled',
  queued: 'runEntryQueued',
} as const satisfies Record<IssueTaskStatus, string>;

const TRIGGER_KEY = {
  assign: 'triggerAssign',
  comment: 'triggerComment',
  status: 'triggerStatus',
  manual: 'triggerManual',
  rerun: 'triggerRerun',
} as const satisfies Record<IssueTaskTriggerKind, string>;

function RunEntryIcon({ task, agent }: { readonly task: IssueTask; readonly agent?: Agent }) {
  if (task.status === 'running' || task.status === 'preparing') {
    return <AgentProviderIcon provider={agent?.provider} size={12} />;
  }
  if (task.status === 'completed') {
    return (
      <TaskCircleCheck
        strokeWidth={1.9}
        size={12}
        aria-hidden="true"
        className="size-3 shrink-0 text-success-foreground"
      />
    );
  }
  if (task.status === 'failed') {
    return <CircleX size={12} aria-hidden="true" className="size-3 shrink-0 text-destructive" />;
  }
  if (task.status === 'queued') {
    return <Clock size={12} aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />;
  }
  return (
    <LoaderCircle size={12} aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
  );
}

export const IssueExecutionRunsList = memo(function IssueExecutionRunsList({
  tasks,
  agents,
  selectedTaskId,
  onSelectTask,
}: IssueExecutionRunsListProps) {
  const t = useTranslator(taskBoardMessages);

  const handleSelectTask = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const taskId = event.currentTarget.dataset.taskId;
    if (taskId) {
      onSelectTask?.(taskId);
    }
  });

  if (tasks.length === 0) {
    return null;
  }

  const agentById = new Map(agents.map((agent) => [agent.agentId, agent]));
  const visibleTasks = tasks.slice(0, 3);

  return (
    <section className="flex flex-col gap-2.25">
      <h3 className="px-0.5 text-micro font-semibold text-muted-foreground">
        {t('executionRunsHeading', { count: tasks.length })}
      </h3>
      <div className="flex flex-col gap-2">
        {visibleTasks.map((task, idx) => {
          const runNumber = tasks.length - idx;
          const isRunning = task.status === 'running' || task.status === 'preparing';
          const isHighlighted = selectedTaskId ? task.taskId === selectedTaskId : isRunning;
          const duration = formatElapsedDuration(task.startedAt ?? task.queuedAt, task.endedAt);
          const triggerLabel = t(TRIGGER_KEY[task.triggerKind]);
          const title = t(RUN_STATUS_KEY[task.status], { num: runNumber });

          return (
            <div
              key={task.taskId}
              className={
                isHighlighted
                  ? 'grid rounded-lg ring-shadow-control bg-task-card-selected py-0.25'
                  : 'grid rounded-lg ring-shadow bg-card'
              }
            >
              <Button
                size="list"
                variant="ghost"
                data-task-id={task.taskId}
                onClick={handleSelectTask}
              >
                <span className="flex w-full min-w-0 flex-col gap-0.5 text-left">
                  <span
                    className={`flex h-3.5 min-w-0 items-center gap-1.25 [&_svg]:size-3 ${isHighlighted ? 'task-heading-baseline' : 'task-text-baseline'}`}
                  >
                    <RunEntryIcon task={task} agent={agentById.get(task.agentId)} />
                    <span
                      className={
                        isRunning
                          ? 'truncate text-micro font-semibold text-foreground'
                          : 'truncate text-micro font-medium text-subtle-foreground'
                      }
                    >
                      {title}
                    </span>
                  </span>
                  <span
                    className={`truncate pl-4.25 font-mono text-task-code font-normal tabular-nums ${isHighlighted ? 'translate-y-px text-subtle-foreground' : 'translate-y-0.5 text-muted-foreground'}`}
                  >
                    {duration ? `${triggerLabel} · ${duration}` : triggerLabel}
                  </span>
                </span>
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
});
