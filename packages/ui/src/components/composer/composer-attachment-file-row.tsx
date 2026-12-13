import { type MouseEvent, memo } from 'react';
import { File, FileText, Folder, RotateCcw, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import type { ComposerAttachmentItem } from './composer-attachments';
import { formatAttachmentBytes } from './composer-helpers';

export interface ComposerAttachmentFileRowProps {
  readonly item: ComposerAttachmentItem;
  readonly removeLabel: string;
  readonly retryLabel: string;
  readonly reattachLabel: string;
  readonly removeToSendLabel: string;
  readonly hasPreviewFile: boolean;
  readonly hasRetryUpload: boolean;
  readonly onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onRetry: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onRemove: (event: MouseEvent<HTMLButtonElement>) => void;
}

function renderRowIcon(item: ComposerAttachmentItem, isUploading: boolean) {
  if (isUploading) {
    return <Spinner size="xs" aria-hidden />;
  }
  const cls = 'size-4 shrink-0 text-muted-foreground';
  if (item.kind === 'directory') {
    return <Folder className={cls} aria-hidden />;
  }
  return item.kind === 'pasted' ? (
    <FileText className={cls} aria-hidden />
  ) : (
    <File className={cls} aria-hidden />
  );
}

function resolveRowMeta(
  item: ComposerAttachmentItem,
  isUploading: boolean,
  reattach: string,
  remove: string,
) {
  if (item.needsReattach) {
    return item.canReattach ? reattach : remove;
  }
  if (isUploading) {
    return `${Math.round((item.uploadProgress ?? 0) * 100)}%`;
  }
  return item.meta ?? formatAttachmentBytes(item.sizeBytes);
}

export const ComposerAttachmentFileRow = memo(function ComposerAttachmentFileRow({
  item,
  removeLabel,
  retryLabel,
  reattachLabel,
  removeToSendLabel,
  hasPreviewFile,
  hasRetryUpload,
  onOpen,
  onRetry,
  onRemove,
}: ComposerAttachmentFileRowProps) {
  const isUploading = item.uploadProgress !== undefined && item.uploadProgress < 1;
  const metaText = resolveRowMeta(item, isUploading, reattachLabel, removeToSendLabel);
  const canOpen =
    (item.kind === 'pasted' && Boolean(item.pastedText)) || (hasPreviewFile && !item.needsReattach);

  return (
    <div
      data-slot="composer-attachment-file-row"
      className={cn(
        'flex min-w-0 items-center gap-2 rounded-md py-1 text-sm text-foreground',
        item.uploadError && '-mx-2 bg-error-surface px-2 text-error-foreground',
      )}
    >
      {renderRowIcon(item, isUploading)}
      {canOpen ? (
        <button
          type="button"
          data-item-id={item.id}
          disabled={item.needsReattach}
          onClick={onOpen}
          className="min-w-0 flex-1 cursor-pointer truncate text-left underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:no-underline"
        >
          {item.name}
        </button>
      ) : (
        <span className="min-w-0 flex-1 truncate">{item.name}</span>
      )}
      {metaText ? (
        <span
          className={cn(
            'shrink-0 text-xs tabular-nums',
            item.needsReattach ? 'text-warning-foreground' : 'text-secondary-label',
          )}
        >
          {metaText}
        </span>
      ) : null}
      {!item.needsReattach && item.uploadError && hasRetryUpload ? (
        <SharedTooltipTrigger label={item.uploadError} side="top">
          <Button
            variant="ghost"
            size="icon-xs"
            data-item-id={item.id}
            aria-label={retryLabel}
            onClick={onRetry}
          >
            <RotateCcw aria-hidden />
          </Button>
        </SharedTooltipTrigger>
      ) : null}
      <SharedTooltipTrigger label={removeLabel} side="top">
        <Button
          variant="ghost-muted"
          size="icon-xs"
          data-item-id={item.id}
          data-item-kind={item.kind}
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <X aria-hidden />
        </Button>
      </SharedTooltipTrigger>
    </div>
  );
});
