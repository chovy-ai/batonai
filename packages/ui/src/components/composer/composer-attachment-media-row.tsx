import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ComposerAttachmentMediaTile } from './composer-attachment-media-tile';
import type { ComposerAttachmentItem } from './composer-attachments';

export interface ComposerAttachmentMediaRowProps {
  readonly items: readonly ComposerAttachmentItem[];
  readonly removeLabel: string;
  readonly retryLabel: string;
  readonly preparingLabel?: string;
  readonly nonPersistedLabel?: string;
  readonly onRemove: (id: string, kind: ComposerAttachmentItem['kind']) => void;
  readonly onPreviewImage?: (previewUrl: string, name: string, index: number) => void;
  readonly onRetryUpload?: (id: string) => void;
}

const DEFAULT_NON_PERSISTED_LABEL =
  'Draft attachment could not be saved locally and may be lost on navigation.';

export const ComposerAttachmentMediaRow = memo(function ComposerAttachmentMediaRow({
  items,
  removeLabel,
  retryLabel,
  preparingLabel = 'Preparing',
  nonPersistedLabel = DEFAULT_NON_PERSISTED_LABEL,
  onRemove,
  onPreviewImage,
  onRetryUpload,
}: ComposerAttachmentMediaRowProps) {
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
    <div data-slot="composer-attachment-media-row" className="flex max-w-full flex-wrap gap-2">
      {items.map((item) => (
        <ComposerAttachmentMediaTile
          key={`${item.kind}:${item.id}`}
          item={item}
          removeLabel={removeLabel}
          retryLabel={retryLabel}
          preparingLabel={preparingLabel}
          nonPersistedLabel={nonPersistedLabel}
          hasPreview={Boolean(onPreviewImage)}
          hasRetry={Boolean(onRetryUpload)}
          onPreview={handlePreviewClick}
          onRetry={handleRetryClick}
          onRemove={handleRemoveClick}
        />
      ))}
    </div>
  );
});
