import { useTranslator } from '@batonai/ui';
import { Button, RunStatus, type RunStatusValue } from '@batonai/ui/components';
import { LoaderCircle, Play, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { Agent, IssueTask, IssueTaskStatus } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';
import { formatElapsedDuration } from './issue-format';

export const TASK_STATUS_MESSAGE_KEY = {
  queued: 'executionQueued',
  preparing: 'executionPreparing',
  running: 'executionRunning',
  completed: 'executionCompleted',
  failed: 'executionFailed',
  cancelled: 'executionCancelled',
} as const satisfies Record<IssueTaskStatus, string>;

function toRunStatusValue(status: IssueTaskStatus): RunStatusValue {
  switch (status) {
    case 'queued':
      return 'queued';
    case 'preparing':
    case 'running':
      return 'running';
    case 'completed':
      return 'completed';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'interrupted';
  }
}

export interface IssueExecutionHeaderProps {
  readonly turnIndex?: number;
  readonly targetTask?: IssueTask;
  readonly activeTask?: IssueTask;
  readonly latestTask?: IssueTask;
  readonly agent?: Agent;
  readonly hasAgentAssignee: boolean;
  readonly runningAction: boolean;
  readonly variant?: 'peek' | 'detail';
  readonly onRun: () => void;
  readonly onRerun: () => void;
  readonly onStop: () => void;
}

function formatRunningStatusLabel(
  variant: 'peek' | 'detail',
  elapsed: string,
  streamingLabel: string,
  runningLabel: string,
): string {
  if (variant === 'detail') {
    return streamingLabel;
  }
  return elapsed ? `${runningLabel} · ${elapsed}` : runningLabel;
}

interface ExecutionHeaderActionProps {
  readonly activeTask?: IssueTask;
  readonly latestTask?: IssueTask;
  readonly variant: 'peek' | 'detail';
  readonly runningAction: boolean;
  readonly hasAgentAssignee: boolean;
  readonly onRun: () => void;
  readonly onRerun: () => void;
  readonly onStop: () => void;
}

const ExecutionHeaderAction = observer(function ExecutionHeaderAction({
  activeTask,
  latestTask,
  variant,
  runningAction,
  hasAgentAssignee,
  onRun,
  onRerun,
  onStop,
}: ExecutionHeaderActionProps) {
  const t = useTranslator(taskBoardMessages);
  if (activeTask) {
    if (variant !== 'peek') {
      return null;
    }
    return (
      <Button size="compact" variant="destructive" disabled={runningAction} onClick={onStop}>
        {t('stopAgent')}
      </Button>
    );
  }
  if (latestTask) {
    return (
      <Button
        size="compact"
        variant="outline"
        disabled={runningAction || !hasAgentAssignee}
        onClick={onRerun}
      >
        <RotateCcw size={12} aria-hidden="true" />
        {t('rerunAgent')}
      </Button>
    );
  }
  return (
    <Button
      size="compact"
      variant="default"
      disabled={runningAction || !hasAgentAssignee}
      onClick={onRun}
    >
      <Play size={12} aria-hidden="true" />
      {t('runAgent')}
    </Button>
  );
});

export const IssueExecutionHeader = observer(function IssueExecutionHeader({
  turnIndex,
  targetTask,
  activeTask,
  latestTask,
  agent,
  hasAgentAssignee,
  runningAction,
  variant = 'detail',
  onRun,
  onRerun,
  onStop,
}: IssueExecutionHeaderProps) {
  const t = useTranslator(taskBoardMessages);
  const agentName = agent?.name ?? targetTask?.agentId ?? 'Agent';
  const isRunning = targetTask?.status === 'running' || targetTask?.status === 'preparing';
  const elapsed = targetTask
    ? formatElapsedDuration(targetTask.startedAt ?? targetTask.queuedAt, targetTask.endedAt)
    : '';
  const headingText =
    variant === 'detail' && turnIndex !== undefined && turnIndex > 0
      ? `${agentName} · ${t('turnLabel', { num: turnIndex })}`
      : agentName;

  return (
    <header className="flex min-h-8.75 flex-wrap items-center justify-between gap-2 ring-shadow-divider bg-sidebar px-3 py-1">
      <div className={`flex min-w-0 items-center ${variant === 'peek' ? 'gap-1.25' : 'gap-1.5'}`}>
        {targetTask ? (
          <>
            <AgentProviderIcon provider={agent?.provider} size={14} />
            <span
              className={`truncate text-task-body font-semibold text-foreground ${variant === 'peek' ? 'task-text-baseline' : ''}`}
            >
              {headingText}
            </span>
            {isRunning ? (
              <span
                className={`inline-flex shrink-0 items-center gap-1 font-mono text-task-meta leading-3.5 font-medium tabular-nums text-subtle-foreground ${variant === 'peek' ? 'ml-2 translate-y-px' : 'ml-2.5'}`}
              >
                <LoaderCircle size={12} aria-hidden="true" className="animate-spin" />
                <span>
                  {formatRunningStatusLabel(
                    variant,
                    elapsed,
                    t('streamingStatus'),
                    t('executionRunning'),
                  )}
                </span>
              </span>
            ) : (
              <RunStatus
                status={toRunStatusValue(targetTask.status)}
                label={t(TASK_STATUS_MESSAGE_KEY[targetTask.status])}
              />
            )}
          </>
        ) : (
          <span className="text-task-body font-semibold text-foreground">
            {t('executionSection')}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <ExecutionHeaderAction
          activeTask={activeTask}
          latestTask={latestTask}
          variant={variant}
          runningAction={runningAction}
          hasAgentAssignee={hasAgentAssignee}
          onRun={onRun}
          onRerun={onRerun}
          onStop={onStop}
        />
      </div>
    </header>
  );
});
