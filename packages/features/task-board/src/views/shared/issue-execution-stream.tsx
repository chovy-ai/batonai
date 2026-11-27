import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ConversationMarkdown, ConversationNotice, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef } from 'react';
import {
  type Agent,
  type IssueTask,
  ITaskBoardService,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueExecutionHeader, TASK_STATUS_MESSAGE_KEY } from './issue-execution-header';
import { TaskRunTurnView } from './task-run-turn-view';

export interface IssueExecutionStreamProps {
  readonly issueId: string;
  readonly tasks: readonly IssueTask[];
  readonly activeTask?: IssueTask;
  readonly latestTask?: IssueTask;
  readonly selectedTaskId?: string;
  readonly agents: ReadonlyMap<string, Agent>;
  readonly hasAgentAssignee: boolean;
  readonly runningAction: boolean;
  readonly variant?: 'peek' | 'detail';
  readonly onRun: () => void;
  readonly onRerun: () => void;
  readonly onStop: (taskId: string) => void;
}

export const IssueExecutionStream = observer(function IssueExecutionStream({
  tasks,
  activeTask,
  latestTask,
  selectedTaskId,
  agents,
  hasAgentAssignee,
  runningAction,
  variant = 'detail',
  onRun,
  onRerun,
  onStop,
}: IssueExecutionStreamProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);

  const targetTask =
    (selectedTaskId ? tasks.find((task) => task.taskId === selectedTaskId) : undefined) ??
    activeTask ??
    latestTask ??
    tasks[0];

  const targetTaskRef = useRef(targetTask);
  targetTaskRef.current = targetTask;
  const targetTaskId = targetTask?.taskId;

  useEffect(() => {
    if (!targetTaskId) {
      return;
    }
    const hold = service.openTaskRun(targetTaskId, targetTaskRef.current);
    return () => hold.dispose();
  }, [service, targetTaskId]);

  const run = targetTask ? service.taskRun(targetTask.taskId) : undefined;
  const agent = targetTask ? agents.get(targetTask.agentId) : undefined;

  const handleLoadOlder = usePersistCallback(() => {
    if (targetTask) {
      void service.loadOlderTaskTurns(targetTask.taskId);
    }
  });

  const handleRetry = usePersistCallback(() => {
    if (targetTask) {
      service.retryTaskRun(targetTask.taskId);
    }
  });
  const streamError = run?.error ?? (run?.sync.status === 'error' ? run.sync.error : undefined);

  const handleStop = usePersistCallback(() => {
    if (activeTask) {
      onStop(activeTask.taskId);
    }
  });

  const renderBody = () => {
    if (!targetTask) {
      return <p className="py-1 text-caption text-muted-foreground">{t('noExecutionRuns')}</p>;
    }
    if (run && run.turnIds.length > 0) {
      return (
        <div className="flex flex-col gap-3">
          {run.turnIds.map((turnId) => {
            const turnModel = run.turns.get(turnId);
            return turnModel ? (
              <TaskRunTurnView variant={variant} key={turnId} run={run} turnModel={turnModel} />
            ) : null;
          })}
        </div>
      );
    }
    if (run?.sync.status === 'loading') {
      return (
        <div className="flex items-center gap-2 py-2 text-caption text-muted-foreground">
          <Spinner size="sm" />
          <span>{t(TASK_STATUS_MESSAGE_KEY[targetTask.status])}</span>
        </div>
      );
    }
    if (targetTask.resultSummary) {
      return <ConversationMarkdown text={targetTask.resultSummary} />;
    }
    if (targetTask.errorMsg) {
      return <ConversationNotice text={targetTask.errorMsg} />;
    }
    return null;
  };

  return (
    <section className="flex flex-col overflow-hidden rounded-lg ring-shadow-control bg-card">
      <IssueExecutionHeader
        turnIndex={run?.latestTurn?.turn.index}
        targetTask={targetTask}
        activeTask={activeTask}
        latestTask={latestTask}
        agent={agent}
        hasAgentAssignee={hasAgentAssignee}
        runningAction={runningAction}
        variant={variant}
        onRun={onRun}
        onRerun={onRerun}
        onStop={handleStop}
      />
      <div
        className={
          variant === 'peek'
            ? 'flex flex-col gap-2.5 px-3 pt-3 pb-4.25'
            : 'flex flex-col gap-2.5 px-3.5 pt-3 pb-3.25'
        }
      >
        {streamError && (
          <div role="alert">
            <ConversationNotice
              text={streamError.message}
              actionLabel={t('retry')}
              onAction={handleRetry}
            />
          </div>
        )}
        {run?.olderError && (
          <div role="alert">
            <ConversationNotice text={run.olderError.message} />
          </div>
        )}
        {run?.hasOlderTurns && (
          <div className="flex justify-center">
            <Button size="xs" variant="ghost" disabled={run.loadingOlder} onClick={handleLoadOlder}>
              {run.loadingOlder ? <Spinner size="sm" /> : null}
              {t('executionLoadOlder')}
            </Button>
          </div>
        )}
        {renderBody()}
      </div>
    </section>
  );
});
