import { memo, type PointerEvent, useId, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, Pause, Play } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { InlineButton } from '../button/inline-button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ComposerBannerAttachment } from './composer-banner-attachment';
import { ComposerBannerSurface } from './composer-banner-surface';
import { ComposerQueueRow } from './composer-queue-row';

const QUEUE_VISIBLE_ROWS = 3;
const preventPointerFocus = (event: PointerEvent<HTMLButtonElement>) => event.preventDefault();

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
  readonly pending?: boolean;
  readonly editable?: boolean;
  readonly canSendNow?: boolean;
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
  readonly editing?: string;
  readonly saving?: string;
  readonly showAll?: string;
  readonly showLess?: string;
}

export interface ComposerQueuePanelProps {
  readonly items: readonly QueuedSubmissionView[];
  readonly paused: boolean;
  readonly pauseReason?: string;
  readonly isRunning?: boolean;
  readonly editingSubmissionId?: string;
  readonly busySubmissionId?: string;
  readonly steerShortcutKeyParts?: readonly string[];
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

export const ComposerQueuePanel = memo(function ComposerQueuePanel(props: ComposerQueuePanelProps) {
  const { items, paused, pauseReason, labels, embedded = false, isRunning = false } = props;
  const [expanded, setExpanded] = useState(false);
  const queueListId = useId();
  const handleTogglePaused = usePersistCallback(() => props.onTogglePaused(!paused));
  const handleToggleExpanded = usePersistCallback(() => setExpanded((prev) => !prev));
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
  const toggleLabel = expanded
    ? (labels.showLess ?? 'Show less')
    : (labels.showAll ?? `Show all ${items.length}`);

  const attachment = (
    <ComposerBannerAttachment data-slot={embedded ? 'composer-queue-panel' : undefined}>
      <ComposerBannerSurface
        variant={paused ? 'warning' : 'default'}
        className="px-3 pt-2.5 pb-2 text-xs after:block after:h-(--baton-composer-attachment-overlap)"
      >
        <section
          aria-label={`${items.length} ${labels.title}`}
          data-thread-queue="true"
          className="relative flex flex-col gap-1.5"
        >
          <span className="sr-only" aria-live="polite">
            {items.length} {labels.title}
          </span>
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
            <Button
              variant="ghost-muted"
              size="xs"
              onPointerDown={preventPointerFocus}
              onClick={handleTogglePaused}
            >
              {paused ? (
                <Play className="size-3" aria-hidden />
              ) : (
                <Pause className="size-3" aria-hidden />
              )}
              <span>{paused ? labels.resume : labels.pause}</span>
            </Button>
          </div>
          <ol id={queueListId} className="flex flex-col gap-1.5">
            {visibleItems.map((item, index) => (
              <ComposerQueueRow
                key={item.submissionId}
                item={item}
                index={index}
                total={items.length}
                isEditing={props.editingSubmissionId === item.submissionId}
                isBusy={props.busySubmissionId !== undefined}
                isRunning={isRunning}
                steerShortcutKeyParts={index === 0 ? props.steerShortcutKeyParts : undefined}
                labels={labels}
                onEdit={props.onEdit}
                onCancelEdit={props.onCancelEdit}
                onMove={props.onMove}
                onSendNow={props.onSendNow}
                onRemove={props.onRemove}
                onPreviewImage={props.onPreviewImage}
              />
            ))}
          </ol>
          {hasOverflow ? (
            <div className="flex justify-end pe-0.5 pt-0.5 text-xs">
              <InlineButton
                tone="muted"
                aria-expanded={expanded}
                aria-controls={queueListId}
                onPointerDown={preventPointerFocus}
                onClick={handleToggleExpanded}
              >
                <span>{toggleLabel}</span>
                <ChevronDown
                  className={cn(
                    'size-3.5 transition-transform duration-150 motion-reduce:transition-none',
                    expanded && 'rotate-180',
                  )}
                  aria-hidden
                />
              </InlineButton>
            </div>
          ) : null}
        </section>
      </ComposerBannerSurface>
    </ComposerBannerAttachment>
  );

  return embedded ? (
    attachment
  ) : (
    <div
      data-slot="composer-queue-panel"
      className="mx-auto w-full max-w-(--baton-chat-content-max-width)"
    >
      {attachment}
    </div>
  );
});
