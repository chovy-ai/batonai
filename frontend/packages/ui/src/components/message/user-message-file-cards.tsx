import { type MouseEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Download, File } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { UserMessageAttachment } from './user-message-attachments';

const USER_FILE_CARDS_FOLD_AT = 4;

export interface UserMessageFileCardsProps {
  readonly files: readonly UserMessageAttachment[];
  readonly firstCardClassName?: string;
  readonly lastCardClassName?: string;
  readonly onOpenFile?: (file: UserMessageAttachment) => void;
  readonly onDownloadFile?: (file: UserMessageAttachment) => void;
}

function formatFileSize(bytes?: number): string | undefined {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return undefined;
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function resolveExtension(name: string): string {
  const match = /\.([a-z0-9]{1,8})$/i.exec(name);
  return match?.[1]?.toUpperCase() ?? 'FILE';
}

export const UserMessageFileCards = memo(function UserMessageFileCards({
  files,
  firstCardClassName,
  lastCardClassName,
  onOpenFile,
  onDownloadFile,
}: UserMessageFileCardsProps) {
  const [expanded, setExpanded] = useState(false);

  const handleToggle = usePersistCallback(() => setExpanded((prev) => !prev));
  const handleOpen = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.fileId;
    const found = files.find((item) => item.id === id);
    if (found) {
      onOpenFile?.(found);
    }
  });
  const handleDownload = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.fileId;
    const found = files.find((item) => item.id === id);
    if (!found) {
      return;
    }
    if (onDownloadFile) {
      onDownloadFile(found);
      return;
    }
    if (found.url) {
      const link = document.createElement('a');
      link.href = found.url;
      link.download = found.name;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  });

  if (files.length === 0) {
    return null;
  }

  const foldable = files.length > USER_FILE_CARDS_FOLD_AT;
  const shown = foldable && !expanded ? files.slice(0, USER_FILE_CARDS_FOLD_AT - 1) : files;
  const hiddenCount = files.length - shown.length;

  return (
    <div data-slot="user-message-file-cards" className="flex max-w-[80%] flex-col items-end gap-1">
      {shown.map((file, index) => {
        const ext = resolveExtension(file.name);
        const size = formatFileSize(file.sizeBytes);
        const metaText = size ? `${ext} · ${size}` : ext;
        const canDownload = file.downloadable !== false && Boolean(onDownloadFile || file.url);
        const canPreview = file.downloadable !== false && Boolean(onOpenFile);

        const identity = (
          <>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-background/60">
              <File className="size-4 text-icon-muted" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  'block truncate text-sm font-medium',
                  canPreview && 'group-hover/file:underline',
                )}
              >
                {file.name}
              </span>
              <span className="block text-xs tabular-nums text-muted-foreground">
                {file.downloadable === false ? 'Sending…' : metaText}
              </span>
            </span>
          </>
        );

        return (
          <div
            key={file.id}
            data-slot="user-file-card"
            className={cn(
              'flex w-64 max-w-full items-center gap-1 rounded-2xl bg-message py-2 ps-2 pe-1 text-message-foreground',
              index === 0 && firstCardClassName,
              index === shown.length - 1 && !foldable && lastCardClassName,
            )}
          >
            {canPreview ? (
              <button
                type="button"
                data-file-id={file.id}
                aria-label={`Preview ${file.name}`}
                onClick={handleOpen}
                className="group/file flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
              >
                {identity}
              </button>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-3">{identity}</div>
            )}
            <SharedTooltipTrigger label={`Download ${file.name}`}>
              <Button
                type="button"
                variant="ghost-muted"
                size="icon-xs"
                data-file-id={file.id}
                disabled={!canDownload}
                aria-label={`Download ${file.name}`}
                onClick={handleDownload}
              >
                <Download className="size-3.5" />
              </Button>
            </SharedTooltipTrigger>
          </div>
        );
      })}
      {foldable ? (
        <Button
          type="button"
          size="xs"
          variant="ghost-muted"
          aria-expanded={expanded}
          onClick={handleToggle}
        >
          {expanded ? 'Show less' : `Show ${hiddenCount} more`}
        </Button>
      ) : null}
    </div>
  );
});
