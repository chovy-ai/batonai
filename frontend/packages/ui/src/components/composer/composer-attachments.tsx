import { type MouseEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Dialog } from '../dialog/dialog';
import { DialogHeader } from '../dialog/dialog-header';
import { DialogPanel } from '../dialog/dialog-panel';
import { DialogPopup } from '../dialog/dialog-popup';
import { DialogTitle } from '../dialog/dialog-title';
import { ComposerAttachmentFileRow } from './composer-attachment-file-row';
import { ComposerAttachmentMediaRow } from './composer-attachment-media-row';

export interface ComposerAttachmentItem {
  readonly id: string;
  readonly name: string;
  readonly kind: 'image' | 'video' | 'file' | 'pasted' | 'path' | 'directory';
  readonly previewUrl?: string;
  readonly meta?: string;
  readonly sizeBytes?: number;
  readonly preparing?: boolean;
  readonly nonPersisted?: boolean;
  readonly needsReattach?: boolean;
  readonly canReattach?: boolean;
  readonly uploadProgress?: number;
  readonly uploadError?: string;
  readonly pastedText?: string;
}

export interface ComposerAttachmentsProps {
  readonly items: readonly ComposerAttachmentItem[];
  readonly removeLabel: string;
  readonly retryLabel?: string;
  readonly preparingLabel?: string;
  readonly nonPersistedLabel?: string;
  readonly reattachLabel?: string;
  readonly removeToSendLabel?: string;
  readonly onRemove: (id: string, kind: ComposerAttachmentItem['kind']) => void;
  readonly onPreviewImage?: (previewUrl: string, name: string, index: number) => void;
  readonly onPreviewFile?: (id: string) => void;
  readonly onRetryUpload?: (id: string) => void;
}

export const ComposerAttachments = memo(function ComposerAttachments({
  items,
  removeLabel,
  retryLabel = 'Retry',
  preparingLabel = 'Preparing',
  nonPersistedLabel,
  reattachLabel = 'Attach again',
  removeToSendLabel = 'Remove to send',
  onRemove,
  onPreviewImage,
  onPreviewFile,
  onRetryUpload,
}: ComposerAttachmentsProps) {
  const [previewPasted, setPreviewPasted] = useState<ComposerAttachmentItem | null>(null);
  const mediaItems = useMemo(
    () => items.filter((item) => item.kind === 'image' || item.kind === 'video'),
    [items],
  );
  const fileItems = useMemo(
    () => items.filter((item) => item.kind !== 'image' && item.kind !== 'video'),
    [items],
  );

  const handleRemoveClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const { itemId, itemKind } = event.currentTarget.dataset;
    if (itemId && itemKind) {
      onRemove(itemId, itemKind as ComposerAttachmentItem['kind']);
    }
  });
  const handleRetryClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const id = event.currentTarget.dataset.itemId;
    if (id && onRetryUpload) {
      onRetryUpload(id);
    }
  });
  const handleRowOpen = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.itemId;
    const match = id ? fileItems.find((item) => item.id === id) : undefined;
    if (match?.kind === 'pasted' && match.pastedText) {
      setPreviewPasted(match);
    } else if (match && onPreviewFile && !match.needsReattach) {
      onPreviewFile(match.id);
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
    <div data-slot="composer-attachments" className="flex flex-col gap-2.5 px-4 pt-3 sm:pt-3.5">
      <ComposerAttachmentMediaRow
        items={mediaItems}
        removeLabel={removeLabel}
        retryLabel={retryLabel}
        preparingLabel={preparingLabel}
        nonPersistedLabel={nonPersistedLabel}
        onRemove={onRemove}
        onPreviewImage={onPreviewImage}
        onRetryUpload={onRetryUpload}
      />
      {fileItems.length > 0 ? (
        <div data-slot="composer-attachment-file-list" className="flex flex-col gap-1">
          {fileItems.map((item) => (
            <ComposerAttachmentFileRow
              key={`${item.kind}:${item.id}`}
              item={item}
              removeLabel={removeLabel}
              retryLabel={retryLabel}
              reattachLabel={reattachLabel}
              removeToSendLabel={removeToSendLabel}
              hasPreviewFile={Boolean(onPreviewFile)}
              hasRetryUpload={Boolean(onRetryUpload)}
              onOpen={handleRowOpen}
              onRetry={handleRetryClick}
              onRemove={handleRemoveClick}
            />
          ))}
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
