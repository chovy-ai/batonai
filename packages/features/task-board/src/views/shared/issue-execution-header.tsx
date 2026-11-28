import { useTranslator } from '@batonai/ui';
import { Button, RunStatus, type RunStatusValue } from '@batonai/ui/components';
import { Play, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { Agent, IssueTask, IssueTaskStatus } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';
import { IssueExecutionChanges } from './issue-execution-changes';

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
  readonly runNumber?: number;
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
  runningAction,
  hasAgentAssignee,
  onRun,
  onRerun,
}: ExecutionHeaderActionProps) {
  const t = useTranslator(taskBoardMessages);
  if (activeTask) {
    return null;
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
  runNumber,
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
  const runLabel = runNumber !== undefined ? `· ${t('runNumber', { num: runNumber })}` : '';

  return (
    <header className="flex h-5 flex-wrap items-center justify-between gap-2">
      <div
        className={`flex min-w-0 translate-y-px items-center ${variant === 'peek' ? 'gap-1.25' : 'gap-1.5'}`}
      >
        {targetTask ? (
          <>
            <AgentProviderIcon provider={agent?.provider} size={variant === 'peek' ? 14 : 15} />
            <span className="truncate text-label font-semibold text-foreground">{agentName}</span>
            <span className="ml-px text-caption text-muted-foreground">{runLabel}</span>
            {!isRunning && (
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
        {targetTask && <IssueExecutionChanges taskId={targetTask.taskId} />}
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
