import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Image as ImageIcon, RotateCcw, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Image } from '../image/image';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import type { ComposerAttachmentItem } from './composer-attachments';

export interface ComposerAttachmentMediaRowProps {
  readonly items: readonly ComposerAttachmentItem[];
  readonly removeLabel: string;
  readonly retryLabel: string;
  readonly onRemove: (id: string, kind: ComposerAttachmentItem['kind']) => void;
  readonly onPreviewImage?: (previewUrl: string, name: string, index: number) => void;
  readonly onRetryUpload?: (id: string) => void;
}

export const ComposerAttachmentMediaRow = memo(function ComposerAttachmentMediaRow({
  items,
  removeLabel,
  retryLabel,
  onRemove,
  onPreviewImage,
  onRetryUpload,
}: ComposerAttachmentMediaRowProps) {
  const handleRemoveClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const id = event.currentTarget.dataset.itemId;
    if (id) {
      onRemove(id, 'image');
    }
  });

  const handleRetryClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const id = event.currentTarget.dataset.itemId;
    if (id && onRetryUpload) {
      onRetryUpload(id);
    }
  });

  const handlePreviewClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.itemId;
    if (!id || !onPreviewImage) {
      return;
    }
    const index = items.findIndex((item) => item.id === id);
    const match = index >= 0 ? items[index] : undefined;
    if (match?.previewUrl) {
      onPreviewImage(match.previewUrl, match.name, index);
    }
  });

  if (items.length === 0) {
    return null;
  }

  return (
    <div data-slot="composer-attachment-media-row" className="flex flex-wrap items-center gap-2">
      {items.map((item) => {
        const isUploading = item.uploadProgress !== undefined && item.uploadProgress < 1;
        const pct = isUploading ? Math.round((item.uploadProgress ?? 0) * 100) : null;
        return (
          <div
            key={`image:${item.id}`}
            data-slot="composer-image-tile"
            className={cn(
              'group/tile relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border/80 bg-muted/40',
              item.uploadError && 'border-error/60',
            )}
          >
            {item.previewUrl ? (
              <button
                type="button"
                data-item-id={item.id}
                aria-label={item.name}
                disabled={!onPreviewImage || isUploading}
                onClick={handlePreviewClick}
                className={cn(
                  'block size-full overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  onPreviewImage && !isUploading && 'cursor-zoom-in',
                )}
              >
                <Image
                  src={item.previewUrl}
                  alt={item.name}
                  className="size-full object-cover transition-transform duration-150 group-hover/tile:scale-105"
                />
              </button>
            ) : (
              <div className="flex size-full items-center justify-center text-muted-foreground">
                <ImageIcon className="size-5" aria-hidden />
              </div>
            )}

            {isUploading ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-scrim/55 text-2xs font-medium text-on-solid">
                <Spinner size="xs" aria-hidden />
                <span className="tabular-nums">{pct}%</span>
              </div>
            ) : null}

            {item.uploadError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-scrim/65 p-1 text-center text-3xs text-on-solid">
                {onRetryUpload ? (
                  <SharedTooltipTrigger label={item.uploadError} side="top">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      data-item-id={item.id}
                      aria-label={retryLabel}
                      onClick={handleRetryClick}
                      className="size-6 rounded-full bg-error text-on-solid hover:bg-error/90"
                    >
                      <RotateCcw className="size-3" />
                    </Button>
                  </SharedTooltipTrigger>
                ) : (
                  <span className="truncate">{item.uploadError}</span>
                )}
              </div>
            ) : null}

            <SharedTooltipTrigger label={removeLabel} side="top">
              <Button
                variant="secondary"
                size="icon-xs"
                data-item-id={item.id}
                aria-label={removeLabel}
                onClick={handleRemoveClick}
                className="absolute top-1 right-1 size-4 rounded-full border border-border/70 bg-background/90 p-0 text-foreground opacity-90 shadow-xs hover:bg-background hover:opacity-100"
              >
                <X className="size-2.5" />
              </Button>
            </SharedTooltipTrigger>
          </div>
        );
      })}
    </div>
  );
});
