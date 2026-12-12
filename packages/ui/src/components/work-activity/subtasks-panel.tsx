import { type MouseEvent, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Bot, Check, ChevronRight, ShieldCheck, X } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyTitle } from '../empty/empty-title';
import { QuestionCard } from '../interaction/question-card';
import { Spinner } from '../spinner/spinner';
import {
  buildSubtaskApprovalScopes,
  DEFAULT_SUBTASK_QUESTION_LABELS,
  type SubtaskApprovalScope,
  type SubtaskItemView,
  type SubtasksPanelLabels,
  type SubtasksPanelProps,
} from './subtasks-panel-types';

export type { SubtaskApprovalScope, SubtaskItemView, SubtasksPanelLabels, SubtasksPanelProps };

export const SubtasksPanel = memo(function SubtasksPanel({
  tasks,
  labels,
  onSelectTask,
  onApproveTask,
  onDeclineTask,
  onAnswerQuestion,
  onCancelQuestion,
}: SubtasksPanelProps) {
  const questionLabels = useMemo(
    () => labels.question ?? DEFAULT_SUBTASK_QUESTION_LABELS,
    [labels.question],
  );
  const scopes = useMemo(() => buildSubtaskApprovalScopes(labels), [labels]);

  const handleSelectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const taskId = event.currentTarget.dataset.taskId;
    if (taskId) {
      onSelectTask?.(taskId);
    }
  });
  const handleDecision = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const { taskId, interactionId, decision, scope } = event.currentTarget.dataset;
    if (!taskId || !interactionId) {
      return;
    }
    if (decision === 'decline') {
      onDeclineTask?.(taskId, interactionId);
    } else if (scope === 'session' || scope === 'parent_session') {
      onApproveTask?.(taskId, interactionId, scope);
    } else {
      onApproveTask?.(taskId, interactionId);
    }
  });
  const handleSubmitQuestion = usePersistCallback(
    (interactionId: string, answers: Record<string, string[]>) => {
      const owner = tasks.find((task) => task.pendingInteractionId === interactionId);
      if (owner) {
        onAnswerQuestion?.(owner.taskId, interactionId, answers);
      }
    },
  );
  const handleCancelQuestion = usePersistCallback((interactionId: string) => {
    const owner = tasks.find((task) => task.pendingInteractionId === interactionId);
    if (owner) {
      onCancelQuestion?.(owner.taskId, interactionId);
    }
  });

  if (tasks.length === 0) {
    return (
      <Empty className="h-full">
        <EmptyTitle>{labels.emptyTitle}</EmptyTitle>
        <EmptyDescription>{labels.emptyDescription}</EmptyDescription>
      </Empty>
    );
  }

  return (
    <div data-slot="subtasks-panel" className="h-full overflow-y-auto p-3">
      <ul className="flex flex-col gap-2">
        {tasks.map((task) => {
          const isRunning = task.status === 'running' || task.status === 'queued';
          const interactionId = task.pendingInteractionId;
          const headerContent = (
            <>
              {isRunning ? (
                <Spinner className="size-3.5 shrink-0 text-primary" />
              ) : (
                <Bot className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                {task.title || task.targetName}
              </span>
              <Badge variant="outline" size="sm">
                {task.status}
              </Badge>
              {onSelectTask ? (
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              ) : null}
            </>
          );
          return (
            <li
              key={task.taskId}
              data-task-id={task.taskId}
              className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-3 text-xs transition-colors"
            >
              {onSelectTask ? (
                <button
                  type="button"
                  data-task-id={task.taskId}
                  onClick={handleSelectClick}
                  className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
                >
                  {headerContent}
                </button>
              ) : (
                <div className="flex items-center gap-2">{headerContent}</div>
              )}
              {task.preview ? (
                <p className="line-clamp-3 text-2xs text-muted-foreground">{task.preview}</p>
              ) : null}
              {task.grantUsesCount ? (
                <div className="flex items-center gap-1 text-2xs text-muted-foreground">
                  <ShieldCheck className="size-3 shrink-0" aria-hidden />
                  <span>{`${labels.grantUsesLabel ?? 'Granted'}: ${task.grantUsesCount}`}</span>
                </div>
              ) : null}
              {interactionId && task.pendingKind === 'approval' ? (
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {scopes.map(([scope, text]) => (
                    <Button
                      key={scope}
                      variant={scope === 'once' ? 'default' : 'secondary'}
                      size="xs"
                      data-task-id={task.taskId}
                      data-interaction-id={interactionId}
                      data-scope={scope}
                      onClick={handleDecision}
                    >
                      {scope === 'once' ? <Check className="size-3" aria-hidden /> : null}
                      <span>{text}</span>
                    </Button>
                  ))}
                  <Button
                    variant="outline"
                    size="xs"
                    data-task-id={task.taskId}
                    data-interaction-id={interactionId}
                    data-decision="decline"
                    onClick={handleDecision}
                  >
                    <X className="size-3" aria-hidden />
                    <span>{labels.decline}</span>
                  </Button>
                </div>
              ) : null}
              {interactionId && task.pendingKind === 'question' && task.pendingQuestions?.length ? (
                <div className="mt-1">
                  <QuestionCard
                    interactionId={interactionId}
                    questions={task.pendingQuestions}
                    labels={questionLabels}
                    onSubmit={handleSubmitQuestion}
                    onCancel={handleCancelQuestion}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
});
