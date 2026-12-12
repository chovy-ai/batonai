import { type MouseEvent, memo, type PointerEvent } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Clock3, Paperclip } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Image } from '../image/image';
import type {
  ComposerQueuePanelLabels,
  QueuedSubmissionThumbnail,
  QueuedSubmissionView,
} from './composer-queue-panel';
import { ComposerQueueRowActions } from './composer-queue-row-actions';

const MAX_VISIBLE_THUMBS = 3;
const preventPointerFocus = (event: PointerEvent<HTMLButtonElement>) => {
  event.preventDefault();
};

export interface ComposerQueueRowProps {
  readonly item: QueuedSubmissionView;
  readonly index: number;
  readonly total: number;
  readonly isEditing: boolean;
  readonly isBusy?: boolean;
  readonly isRunning: boolean;
  readonly steerShortcutKeyParts?: readonly string[];
  readonly labels: ComposerQueuePanelLabels;
  readonly onEdit: (submissionId: string) => void;
  readonly onCancelEdit?: () => void;
  readonly onMove: (submissionId: string, direction: -1 | 1) => void;
  readonly onSendNow: (submissionId: string) => void;
  readonly onRemove: (submissionId: string) => void;
  readonly onPreviewImage?: (src: string, name: string) => void;
}

function renderThumbnails(
  thumbs: readonly QueuedSubmissionThumbnail[],
  canPreview: boolean,
  onThumbClick: (event: MouseEvent<HTMLButtonElement>) => void,
) {
  if (thumbs.length === 0) {
    return null;
  }
  const extra = Math.max(0, thumbs.length - MAX_VISIBLE_THUMBS);
  return (
    <div className="flex shrink-0 items-center gap-1">
      {thumbs.slice(0, MAX_VISIBLE_THUMBS).map((thumb) => (
        <button
          key={thumb.id}
          type="button"
          data-src={thumb.previewUrl}
          data-name={thumb.name}
          aria-label={thumb.name}
          disabled={!canPreview}
          onPointerDown={preventPointerFocus}
          onClick={onThumbClick}
          className="size-7 shrink-0 overflow-hidden rounded-md border border-border/70 bg-background enabled:cursor-zoom-in"
        >
          <Image src={thumb.previewUrl} alt={thumb.name} className="size-full object-cover" />
        </button>
      ))}
      {extra > 0 ? (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/70 bg-muted/60 text-2xs font-medium text-secondary-label tabular-nums">
          +{extra}
        </span>
      ) : null}
    </div>
  );
}

export const ComposerQueueRow = memo(function ComposerQueueRow({
  item,
  index,
  total,
  isEditing,
  isBusy = false,
  isRunning,
  steerShortcutKeyParts,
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
    const { src, name } = event.currentTarget.dataset;
    if (src && onPreviewImage) {
      onPreviewImage(src, name ?? '');
    }
  });

  const sendLabel = isRunning ? (labels.steerNow ?? labels.sendNow) : labels.sendNow;

  return (
    <li
      data-slot="composer-queue-row"
      data-editing={isEditing || undefined}
      aria-posinset={index + 1}
      aria-setsize={total}
      aria-current={isEditing ? 'true' : undefined}
      className="group/queued flex items-center gap-2 rounded-xl border border-dashed border-muted-foreground/35 bg-background/60 px-2.5 py-1.5 transition-colors hover:border-muted-foreground/50 data-editing:border-solid data-editing:border-primary/60 data-editing:bg-primary/5"
    >
      {renderThumbnails(item.thumbnails ?? [], Boolean(onPreviewImage), handleThumbClick)}
      <span className="min-w-0 flex-1 truncate text-foreground">
        {item.text.trim() || `(${item.attachmentCount})`}
      </span>
      {item.attachmentCount > 0 ? (
        <Badge variant="outline" size="sm" className="shrink-0 gap-0.5 tabular-nums">
          <Paperclip className="size-2.5" aria-hidden />
          <span>{item.attachmentCount}</span>
        </Badge>
      ) : null}
      {item.pending ? (
        <span className="flex shrink-0 items-center gap-1 px-1 text-2xs text-muted-foreground">
          <Clock3 className="size-3" aria-hidden />
          <span>{labels.saving ?? 'Saving'}</span>
        </span>
      ) : null}
      {isEditing && onCancelEdit ? (
        <Button
          variant="ghost"
          size="xs"
          onPointerDown={preventPointerFocus}
          onClick={onCancelEdit}
          className="h-5 px-1.5 text-2xs"
        >
          {labels.cancelEdit ?? 'Cancel'}
        </Button>
      ) : null}
      <ComposerQueueRowActions
        index={index}
        total={total}
        disabled={isBusy || Boolean(item.pending)}
        editable={item.editable !== false}
        canSendNow={item.canSendNow !== false}
        isRunning={isRunning}
        sendLabel={sendLabel}
        steerShortcutKeyParts={steerShortcutKeyParts}
        labels={labels}
        onMoveUp={handleMoveUp}
        onMoveDown={handleMoveDown}
        onEdit={handleEdit}
        onSendNow={handleSendNow}
        onRemove={handleRemove}
      />
    </li>
  );
});
