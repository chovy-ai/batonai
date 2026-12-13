import { type MouseEvent, memo } from 'react';
import { CircleAlert, Image as ImageIcon, Play, RotateCcw, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Image } from '../image/image';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ComposerAttachmentItem } from './composer-attachments';

export interface ComposerAttachmentMediaTileProps {
  readonly item: ComposerAttachmentItem;
  readonly removeLabel: string;
  readonly retryLabel: string;
  readonly preparingLabel: string;
  readonly nonPersistedLabel: string;
  readonly hasPreview: boolean;
  readonly hasRetry: boolean;
  readonly onPreview: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onRetry: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onRemove: (event: MouseEvent<HTMLButtonElement>) => void;
}

function renderMediaVisual(
  item: ComposerAttachmentItem,
  canPreview: boolean,
  onPreview: (event: MouseEvent<HTMLButtonElement>) => void,
) {
  if (item.kind === 'video') {
    return (
      <button
        type="button"
        data-item-id={item.id}
        aria-label={item.name}
        disabled={!canPreview}
        onClick={onPreview}
        className={cn(
          'relative flex size-full flex-col items-center justify-center gap-1 px-1 text-on-solid outline-none focus-visible:ring-2 focus-visible:ring-ring',
          canPreview && 'cursor-zoom-in',
        )}
      >
        {item.previewUrl ? (
          <>
            <Image
              src={item.previewUrl}
              alt={item.name}
              className="pointer-events-none absolute inset-0 size-full object-cover"
            />
            <span className="pointer-events-none absolute inset-0 bg-linear-to-t from-scrim/70 via-scrim/10 to-scrim/10" />
          </>
        ) : null}
        <Play className="relative z-10 size-4 fill-current drop-shadow-md" aria-hidden />
      </button>
    );
  }
  if (!item.previewUrl) {
    return (
      <span
        role="img"
        aria-label={item.name}
        className="flex size-full items-center justify-center p-3 text-secondary-label"
      >
        <ImageIcon className="size-4" aria-hidden />
      </span>
    );
  }
  return (
    <button
      type="button"
      data-item-id={item.id}
      aria-label={item.name}
      disabled={!canPreview}
      onClick={onPreview}
      className={cn(
        'block size-full overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring',
        canPreview && 'cursor-zoom-in',
      )}
    >
      <Image
        src={item.previewUrl}
        alt={item.name}
        className="size-full object-cover transition-transform duration-150 group-hover/attachment:scale-105"
      />
    </button>
  );
}

export const ComposerAttachmentMediaTile = memo(function ComposerAttachmentMediaTile({
  item,
  removeLabel,
  retryLabel,
  preparingLabel,
  nonPersistedLabel,
  hasPreview,
  hasRetry,
  onPreview,
  onRetry,
  onRemove,
}: ComposerAttachmentMediaTileProps) {
  const isVideo = item.kind === 'video';
  const isPreparing = Boolean(item.preparing);
  const isUploading = !isPreparing && item.uploadProgress !== undefined && item.uploadProgress < 1;
  const pct = isUploading ? Math.round((item.uploadProgress ?? 0) * 100) : null;
  const canPreview = Boolean(hasPreview && item.previewUrl && !isPreparing && !isUploading);

  return (
    <div
      data-slot={isVideo ? 'composer-video-tile' : 'composer-image-tile'}
      className={cn(
        'group/attachment relative h-16 w-16 shrink-0 snap-start overflow-hidden rounded-lg border border-border/80',
        isVideo ? 'bg-scrim' : 'bg-background',
        item.uploadError && 'border-error/60',
      )}
    >
      {renderMediaVisual(item, canPreview, onPreview)}
      {item.nonPersisted ? (
        <SharedTooltipTrigger label={nonPersistedLabel} side="top" className="max-w-xs">
          <span
            role="img"
            aria-label={nonPersistedLabel}
            className="absolute top-1 left-1 inline-flex items-center justify-center rounded-sm bg-background/85 p-0.5 text-warning-foreground"
          >
            <CircleAlert className="size-3" aria-hidden />
          </span>
        </SharedTooltipTrigger>
      ) : null}
      {isPreparing || isUploading ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-background/85 px-1 text-center text-3xs font-medium text-foreground tabular-nums">
          {isUploading ? `${pct}%` : preparingLabel}
        </span>
      ) : null}
      {item.uploadError ? (
        hasRetry ? (
          <SharedTooltipTrigger label={item.uploadError} side="top">
            <Button
              variant="overlay"
              size="icon-xs"
              data-item-id={item.id}
              aria-label={retryLabel}
              onClick={onRetry}
              className="absolute bottom-1 left-1"
            >
              <RotateCcw aria-hidden />
            </Button>
          </SharedTooltipTrigger>
        ) : (
          <SharedTooltipTrigger label={item.uploadError} side="top">
            <span className="absolute inset-x-0 bottom-0 truncate bg-error-surface/95 px-1 text-center text-3xs font-medium text-error-foreground">
              {item.uploadError}
            </span>
          </SharedTooltipTrigger>
        )
      ) : null}
      <SharedTooltipTrigger label={removeLabel} side="top">
        <Button
          variant="media-close"
          size="icon-xs"
          data-item-id={item.id}
          data-item-kind={item.kind}
          aria-label={removeLabel}
          onClick={onRemove}
          className="absolute top-1 right-1"
        >
          <X aria-hidden />
        </Button>
      </SharedTooltipTrigger>
    </div>
  );
});
