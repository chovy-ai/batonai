import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  ArrowDown,
  ArrowUp,
  CornerUpRight,
  Paperclip,
  Pencil,
  SendHorizontal,
  Trash2,
} from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Image } from '../image/image';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ComposerQueuePanelLabels, QueuedSubmissionView } from './composer-queue-panel';

export interface ComposerQueueRowProps {
  readonly item: QueuedSubmissionView;
  readonly index: number;
  readonly total: number;
  readonly isEditing: boolean;
  readonly isRunning: boolean;
  readonly labels: ComposerQueuePanelLabels;
  readonly onEdit: (submissionId: string) => void;
  readonly onCancelEdit?: () => void;
  readonly onMove: (submissionId: string, direction: -1 | 1) => void;
  readonly onSendNow: (submissionId: string) => void;
  readonly onRemove: (submissionId: string) => void;
  readonly onPreviewImage?: (src: string, name: string) => void;
}

export const ComposerQueueRow = memo(function ComposerQueueRow({
  item,
  index,
  total,
  isEditing,
  isRunning,
  labels,
  onEdit,
  onCancelEdit,
  onMove,
  onSendNow,
  onRemove,
  onPreviewImage,
}: ComposerQueueRowProps) {
  const handleMoveUp = usePersistCallback(() => onMove(item.submissionId, -1));
  const handleMoveDown = usePersistCallback(() => onMove(item.submissionId, 1));
  const handleEdit = usePersistCallback(() => onEdit(item.submissionId));
  const handleSendNow = usePersistCallback(() => onSendNow(item.submissionId));
  const handleRemove = usePersistCallback(() => onRemove(item.submissionId));
  const handleThumbClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const src = event.currentTarget.dataset.src;
    const name = event.currentTarget.dataset.name ?? '';
    if (src && onPreviewImage) {
      onPreviewImage(src, name);
    }
  });

  const sendLabel = isRunning ? (labels.steerNow ?? labels.sendNow) : labels.sendNow;
  const thumbs = item.thumbnails ?? [];

  return (
    <div
      data-slot="composer-queue-row"
      data-editing={isEditing || undefined}
      className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/70 px-2 py-1 transition-colors data-editing:border-primary/60 data-editing:bg-primary/5"
    >
      {thumbs.length > 0 ? (
        <div className="flex shrink-0 items-center gap-1">
          {thumbs.slice(0, 3).map((thumb) => (
            <button
              key={thumb.id}
              type="button"
              data-src={thumb.previewUrl}
              data-name={thumb.name}
              aria-label={thumb.name}
              onClick={handleThumbClick}
              className="size-6 shrink-0 cursor-zoom-in overflow-hidden rounded-sm border border-border/70"
            >
              <Image src={thumb.previewUrl} alt={thumb.name} className="size-full object-cover" />
            </button>
          ))}
        </div>
      ) : null}

      <span className="min-w-0 flex-1 truncate text-foreground">
        {item.text.trim() || `(${item.attachmentCount})`}
      </span>

      {item.attachmentCount > 0 ? (
        <Badge variant="outline" size="sm" className="shrink-0 gap-0.5 tabular-nums">
          <Paperclip className="size-2.5" aria-hidden />
          <span>{item.attachmentCount}</span>
        </Badge>
      ) : null}

      {isEditing && onCancelEdit ? (
        <Button variant="ghost" size="xs" onClick={onCancelEdit} className="h-5 px-1.5 text-2xs">
          {labels.cancelEdit ?? 'Cancel'}
        </Button>
      ) : null}

      <div className="flex shrink-0 items-center gap-0.5">
        <SharedTooltipTrigger label={labels.moveUp} side="top">
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={index === 0}
            aria-label={labels.moveUp}
            onClick={handleMoveUp}
          >
            <ArrowUp className="size-3" />
          </Button>
        </SharedTooltipTrigger>
        <SharedTooltipTrigger label={labels.moveDown} side="top">
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={index === total - 1}
            aria-label={labels.moveDown}
            onClick={handleMoveDown}
          >
            <ArrowDown className="size-3" />
          </Button>
        </SharedTooltipTrigger>
        <SharedTooltipTrigger label={labels.edit} side="top">
          <Button variant="ghost" size="icon-xs" aria-label={labels.edit} onClick={handleEdit}>
            <Pencil className="size-3" />
          </Button>
        </SharedTooltipTrigger>
        <SharedTooltipTrigger label={sendLabel} side="top">
          <Button variant="ghost" size="icon-xs" aria-label={sendLabel} onClick={handleSendNow}>
            {isRunning ? (
              <CornerUpRight className="size-3" />
            ) : (
              <SendHorizontal className="size-3" />
            )}
          </Button>
        </SharedTooltipTrigger>
        <SharedTooltipTrigger label={labels.remove} side="top">
          <Button variant="ghost" size="icon-xs" aria-label={labels.remove} onClick={handleRemove}>
            <Trash2 className="size-3" />
          </Button>
        </SharedTooltipTrigger>
      </div>
    </div>
  );
});
