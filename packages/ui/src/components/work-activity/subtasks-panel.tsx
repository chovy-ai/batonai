import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Bot, Check, X } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyTitle } from '../empty/empty-title';
import { Spinner } from '../spinner/spinner';

export interface SubtaskItemView {
  readonly taskId: string;
  readonly title: string;
  readonly targetName: string;
  readonly status: string;
  readonly preview: string;
  readonly pendingInteractionId?: string;
  readonly pendingKind?: 'approval' | 'question';
}

export interface SubtasksPanelLabels {
  readonly emptyTitle: string;
  readonly emptyDescription: string;
  readonly approveOnce: string;
  readonly decline: string;
}

export interface SubtasksPanelProps {
  readonly tasks: readonly SubtaskItemView[];
  readonly labels: SubtasksPanelLabels;
  readonly onApproveTask?: (taskId: string, interactionId: string) => void;
  readonly onDeclineTask?: (taskId: string, interactionId: string) => void;
}

export const SubtasksPanel = memo(function SubtasksPanel({
  tasks,
  labels,
  onApproveTask,
  onDeclineTask,
}: SubtasksPanelProps) {
  const handleApproveClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const taskId = event.currentTarget.dataset.taskId;
    const interactionId = event.currentTarget.dataset.interactionId;
    if (taskId && interactionId) {
      onApproveTask?.(taskId, interactionId);
    }
  });

  const handleDeclineClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const taskId = event.currentTarget.dataset.taskId;
    const interactionId = event.currentTarget.dataset.interactionId;
    if (taskId && interactionId) {
      onDeclineTask?.(taskId, interactionId);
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
    <div
      data-slot="subtasks-panel"
      role="listbox"
      className="flex h-full flex-col gap-2 overflow-y-auto p-3"
    >
      {tasks.map((task) => {
        const isRunning = task.status === 'running' || task.status === 'queued';
        return (
          <div
            key={task.taskId}
            role="option"
            tabIndex={0}
            aria-selected={false}
            className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-3 text-xs"
          >
            <div className="flex items-center gap-2">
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
            </div>
            {task.preview ? (
              <p className="line-clamp-3 text-2xs text-muted-foreground">{task.preview}</p>
            ) : null}
            {task.pendingInteractionId && task.pendingKind === 'approval' ? (
              <div className="mt-1 flex items-center gap-1.5">
                <Button
                  size="xs"
                  data-task-id={task.taskId}
                  data-interaction-id={task.pendingInteractionId}
                  onClick={handleApproveClick}
                >
                  <Check className="size-3" aria-hidden />
                  <span>{labels.approveOnce}</span>
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  data-task-id={task.taskId}
                  data-interaction-id={task.pendingInteractionId}
                  onClick={handleDeclineClick}
                >
                  <X className="size-3" aria-hidden />
                  <span>{labels.decline}</span>
                </Button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
});
