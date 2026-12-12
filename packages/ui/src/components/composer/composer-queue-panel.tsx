import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, Pause, Play } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ComposerBannerAttachment } from './composer-banner-attachment';
import { ComposerBannerSurface } from './composer-banner-surface';
import { ComposerQueueRow } from './composer-queue-row';

const QUEUE_VISIBLE_ROWS = 3;

export interface QueuedSubmissionThumbnail {
  readonly id: string;
  readonly name: string;
  readonly previewUrl: string;
}

export interface QueuedSubmissionView {
  readonly submissionId: string;
  readonly text: string;
  readonly attachmentCount: number;
  readonly thumbnails?: readonly QueuedSubmissionThumbnail[];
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
  readonly steerNow?: string;
  readonly remove: string;
  readonly cancelEdit?: string;
  readonly showAll?: string;
  readonly showLess?: string;
}

export interface ComposerQueuePanelProps {
  readonly items: readonly QueuedSubmissionView[];
  readonly paused: boolean;
  readonly pauseReason?: string;
  readonly isRunning?: boolean;
  readonly editingSubmissionId?: string;
  readonly embedded?: boolean;
  readonly labels: ComposerQueuePanelLabels;
  readonly onTogglePaused: (paused: boolean) => void;
  readonly onEdit: (submissionId: string) => void;
  readonly onCancelEdit?: () => void;
  readonly onMove: (submissionId: string, direction: -1 | 1) => void;
  readonly onSendNow: (submissionId: string) => void;
  readonly onRemove: (submissionId: string) => void;
  readonly onPreviewImage?: (src: string, name: string) => void;
}

export const ComposerQueuePanel = memo(function ComposerQueuePanel({
  items,
  paused,
  pauseReason,
  isRunning = false,
  editingSubmissionId,
  embedded = false,
  labels,
  onTogglePaused,
  onEdit,
  onCancelEdit,
  onMove,
  onSendNow,
  onRemove,
  onPreviewImage,
}: ComposerQueuePanelProps) {
  const [expanded, setExpanded] = useState(false);

  const handleTogglePaused = usePersistCallback(() => {
    onTogglePaused(!paused);
  });

  const handleToggleExpanded = usePersistCallback(() => {
    setExpanded((prev) => !prev);
  });

  if (items.length === 0) {
    return null;
  }

  const hasOverflow = items.length > QUEUE_VISIBLE_ROWS;
  const visibleItems = hasOverflow && !expanded ? items.slice(0, QUEUE_VISIBLE_ROWS) : items;

  const pausedBadge = paused ? (
    <Badge variant="warning" size="sm">
      {labels.paused}
    </Badge>
  ) : null;

  const attachment = (
    <ComposerBannerAttachment data-slot={embedded ? 'composer-queue-panel' : undefined}>
      <ComposerBannerSurface
        variant={paused ? 'warning' : 'default'}
        className="px-2.5 pt-2 text-xs after:block after:h-(--baton-composer-attachment-overlap)"
      >
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="font-medium text-foreground">{labels.title}</span>
              <Badge variant="secondary" size="sm" className="tabular-nums">
                {items.length}
              </Badge>
              {pausedBadge && pauseReason ? (
                <SharedTooltipTrigger label={pauseReason} side="top" className="max-w-xs">
                  <span>{pausedBadge}</span>
                </SharedTooltipTrigger>
              ) : (
                pausedBadge
              )}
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
            {visibleItems.map((item, index) => (
              <ComposerQueueRow
                key={item.submissionId}
                item={item}
                index={index}
                total={items.length}
                isEditing={editingSubmissionId === item.submissionId}
                isRunning={isRunning}
                labels={labels}
                onEdit={onEdit}
                onCancelEdit={onCancelEdit}
                onMove={onMove}
                onSendNow={onSendNow}
                onRemove={onRemove}
                onPreviewImage={onPreviewImage}
              />
            ))}
          </div>

          {hasOverflow ? (
            <Button
              variant="ghost"
              size="xs"
              onClick={handleToggleExpanded}
              className="h-6 justify-center gap-1 text-2xs text-muted-foreground hover:text-foreground"
            >
              <ChevronDown
                className={cn('size-3 transition-transform', expanded && 'rotate-180')}
                aria-hidden
              />
              <span>
                {expanded
                  ? (labels.showLess ?? 'Show less')
                  : (labels.showAll ?? `Show all ${items.length}`)}
              </span>
            </Button>
          ) : null}
        </div>
      </ComposerBannerSurface>
    </ComposerBannerAttachment>
  );

  if (embedded) {
    return attachment;
  }

  return (
    <div
      data-slot="composer-queue-panel"
      className="mx-auto w-full max-w-(--baton-chat-content-max-width)"
    >
      {attachment}
    </div>
  );
});
