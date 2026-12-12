import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowDown, ArrowUp, Pause, Pencil, Play, SendHorizontal, Trash2 } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';

export interface QueuedSubmissionView {
  readonly submissionId: string;
  readonly text: string;
  readonly attachmentCount: number;
}

export interface ComposerQueuePanelLabels {
  readonly title: string;
  readonly paused: string;
  readonly pause: string;
  readonly resume: string;
  readonly edit: string;
  readonly moveUp: string;
  readonly moveDown: string;
  readonly sendNow: string;
  readonly remove: string;
}

export interface ComposerQueuePanelProps {
  readonly items: readonly QueuedSubmissionView[];
  readonly paused: boolean;
  readonly editingSubmissionId?: string;
  readonly labels: ComposerQueuePanelLabels;
  readonly onTogglePaused: (paused: boolean) => void;
  readonly onEdit: (submissionId: string) => void;
  readonly onMove: (submissionId: string, direction: -1 | 1) => void;
  readonly onSendNow: (submissionId: string) => void;
  readonly onRemove: (submissionId: string) => void;
}

export const ComposerQueuePanel = memo(function ComposerQueuePanel({
  items,
  paused,
  editingSubmissionId,
  labels,
  onTogglePaused,
  onEdit,
  onMove,
  onSendNow,
  onRemove,
}: ComposerQueuePanelProps) {
  const handleTogglePaused = usePersistCallback(() => {
    onTogglePaused(!paused);
  });

  const handleEditClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.submissionId;
    if (id) {
      onEdit(id);
    }
  });

  const handleMoveUpClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.submissionId;
    if (id) {
      onMove(id, -1);
    }
  });

  const handleMoveDownClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.submissionId;
    if (id) {
      onMove(id, 1);
    }
  });

  const handleSendNowClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.submissionId;
    if (id) {
      onSendNow(id);
    }
  });

  const handleRemoveClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.submissionId;
    if (id) {
      onRemove(id);
    }
  });

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      data-slot="composer-queue-panel"
      className="mx-auto -mb-3 flex w-[calc(100%-2.25rem)] max-w-[calc(var(--baton-chat-content-max-width)-2.25rem)] flex-col gap-1.5 rounded-t-2xl border border-b-0 border-border/80 bg-card/90 px-3 pt-2 pb-4 text-xs dark:bg-surface-raised"
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <span className="font-medium text-foreground">{labels.title}</span>
          <Badge variant="secondary" size="sm">
            {items.length}
          </Badge>
          {paused ? (
            <Badge variant="warning" size="sm">
              {labels.paused}
            </Badge>
          ) : null}
        </div>
        <Button variant="ghost" size="xs" onClick={handleTogglePaused}>
          {paused ? (
            <Play className="size-3" aria-hidden />
          ) : (
            <Pause className="size-3" aria-hidden />
          )}
          <span>{paused ? labels.resume : labels.pause}</span>
        </Button>
      </div>

      <div className="flex flex-col gap-1">
        {items.map((item, index) => (
          <div
            key={item.submissionId}
            data-editing={editingSubmissionId === item.submissionId || undefined}
            className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/70 px-2 py-1"
          >
            <span className="min-w-0 flex-1 truncate text-foreground">
              {item.text.trim() || `(${item.attachmentCount})`}
            </span>
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon-xs"
                data-submission-id={item.submissionId}
                disabled={index === 0}
                aria-label={labels.moveUp}
                onClick={handleMoveUpClick}
              >
                <ArrowUp className="size-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                data-submission-id={item.submissionId}
                disabled={index === items.length - 1}
                aria-label={labels.moveDown}
                onClick={handleMoveDownClick}
              >
                <ArrowDown className="size-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                data-submission-id={item.submissionId}
                aria-label={labels.edit}
                onClick={handleEditClick}
              >
                <Pencil className="size-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                data-submission-id={item.submissionId}
                aria-label={labels.sendNow}
                onClick={handleSendNowClick}
              >
                <SendHorizontal className="size-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                data-submission-id={item.submissionId}
                aria-label={labels.remove}
                onClick={handleRemoveClick}
              >
                <Trash2 className="size-3" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});
