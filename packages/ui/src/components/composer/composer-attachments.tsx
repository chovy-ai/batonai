import { type MouseEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { File, FileText, Folder, RotateCcw, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';
import { DialogHeader } from '../dialog/dialog-header';
import { DialogPanel } from '../dialog/dialog-panel';
import { DialogPopup } from '../dialog/dialog-popup';
import { DialogTitle } from '../dialog/dialog-title';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import { ComposerAttachmentMediaRow } from './composer-attachment-media-row';
import { formatAttachmentBytes } from './composer-helpers';

export interface ComposerAttachmentItem {
  readonly id: string;
  readonly name: string;
  readonly kind: 'image' | 'file' | 'pasted' | 'path' | 'directory';
  readonly previewUrl?: string;
  readonly meta?: string;
  readonly sizeBytes?: number;
  readonly uploadProgress?: number;
  readonly uploadError?: string;
  readonly pastedText?: string;
}

export interface ComposerAttachmentsProps {
  readonly items: readonly ComposerAttachmentItem[];
  readonly removeLabel: string;
  readonly retryLabel?: string;
  readonly onRemove: (id: string, kind: ComposerAttachmentItem['kind']) => void;
  readonly onPreviewImage?: (previewUrl: string, name: string, index: number) => void;
  readonly onRetryUpload?: (id: string) => void;
}

function renderChipIcon(item: ComposerAttachmentItem, isUploading: boolean) {
  if (isUploading) {
    return <Spinner size="xs" aria-hidden />;
  }
  if (item.kind === 'directory') {
    return <Folder className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
  }
  if (item.kind === 'pasted') {
    return <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
  }
  return <File className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
}

function resolveChipMeta(item: ComposerAttachmentItem, isUploading: boolean): string | undefined {
  if (isUploading) {
    return `${Math.round((item.uploadProgress ?? 0) * 100)}%`;
  }
  return item.meta ?? formatAttachmentBytes(item.sizeBytes);
}

export const ComposerAttachments = memo(function ComposerAttachments({
  items,
  removeLabel,
  retryLabel = 'Retry',
  onRemove,
  onPreviewImage,
  onRetryUpload,
}: ComposerAttachmentsProps) {
  const [previewPasted, setPreviewPasted] = useState<ComposerAttachmentItem | null>(null);

  const imageItems = useMemo(() => items.filter((item) => item.kind === 'image'), [items]);
  const nonImageItems = useMemo(() => items.filter((item) => item.kind !== 'image'), [items]);

  const handleRemoveClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const id = event.currentTarget.dataset.itemId;
    const kind = event.currentTarget.dataset.itemKind as ComposerAttachmentItem['kind'] | undefined;
    if (id && kind) {
      onRemove(id, kind);
    }
  });

  const handleRetryClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const id = event.currentTarget.dataset.itemId;
    if (id && onRetryUpload) {
      onRetryUpload(id);
    }
  });

  const handlePastedOpen = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.itemId;
    const match = nonImageItems.find((item) => item.id === id && item.pastedText);
    if (match) {
      setPreviewPasted(match);
    }
  });

  const handleDialogOpenChange = usePersistCallback((open: boolean) => {
    if (!open) {
      setPreviewPasted(null);
    }
  });

  if (items.length === 0) {
    return null;
  }

  return (
    <div data-slot="composer-attachments" className="flex flex-col gap-2 px-3 pt-2.5">
      <ComposerAttachmentMediaRow
        items={imageItems}
        removeLabel={removeLabel}
        retryLabel={retryLabel}
        onRemove={onRemove}
        onPreviewImage={onPreviewImage}
        onRetryUpload={onRetryUpload}
      />

      {nonImageItems.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {nonImageItems.map((item) => {
            const isUploading = item.uploadProgress !== undefined && item.uploadProgress < 1;
            const metaText = resolveChipMeta(item, isUploading);
            const hasPasted = item.kind === 'pasted' && Boolean(item.pastedText);
            return (
              <div
                key={`${item.kind}:${item.id}`}
                className={cn(
                  'flex max-w-60 items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-2 py-1 text-xs text-foreground',
                  item.uploadError && 'border-error/60 bg-error-surface',
                )}
              >
                {renderChipIcon(item, isUploading)}
                {hasPasted ? (
                  <button
                    type="button"
                    data-item-id={item.id}
                    onClick={handlePastedOpen}
                    className="min-w-0 truncate text-left underline-offset-2 hover:underline"
                  >
                    {item.name}
                  </button>
                ) : (
                  <span className="min-w-0 truncate">{item.name}</span>
                )}
                {metaText ? (
                  <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
                    {metaText}
                  </span>
                ) : null}
                {item.uploadError && onRetryUpload ? (
                  <SharedTooltipTrigger label={item.uploadError} side="top">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      data-item-id={item.id}
                      aria-label={retryLabel}
                      onClick={handleRetryClick}
                      className="size-4 p-0 text-error-foreground"
                    >
                      <RotateCcw className="size-3" />
                    </Button>
                  </SharedTooltipTrigger>
                ) : null}
                <SharedTooltipTrigger label={removeLabel} side="top">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    data-item-id={item.id}
                    data-item-kind={item.kind}
                    aria-label={removeLabel}
                    onClick={handleRemoveClick}
                    className="size-4 p-0"
                  >
                    <X className="size-3" />
                  </Button>
                </SharedTooltipTrigger>
              </div>
            );
          })}
        </div>
      ) : null}

      <Dialog open={previewPasted !== null} onOpenChange={handleDialogOpenChange}>
        <DialogPopup className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{previewPasted?.name ?? ''}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <pre className="max-h-96 overflow-auto rounded-lg border border-border bg-code p-3 font-mono text-xs break-words whitespace-pre-wrap text-foreground">
              {previewPasted?.pastedText ?? ''}
            </pre>
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </div>
  );
});
