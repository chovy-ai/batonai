import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { File, FileText, Folder, Image as ImageIcon, X } from '../../icons';
import { Button } from '../button/button';
import { Image } from '../image/image';

export interface ComposerAttachmentItem {
  readonly id: string;
  readonly name: string;
  readonly kind: 'image' | 'file' | 'pasted' | 'path' | 'directory';
  readonly previewUrl?: string;
  readonly meta?: string;
}

export interface ComposerAttachmentsProps {
  readonly items: readonly ComposerAttachmentItem[];
  readonly removeLabel: string;
  readonly onRemove: (id: string, kind: ComposerAttachmentItem['kind']) => void;
}

export const ComposerAttachments = memo(function ComposerAttachments({
  items,
  removeLabel,
  onRemove,
}: ComposerAttachmentsProps) {
  const handleRemoveClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.itemId;
    const kind = event.currentTarget.dataset.itemKind as ComposerAttachmentItem['kind'] | undefined;
    if (id && kind) {
      onRemove(id, kind);
    }
  });

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      data-slot="composer-attachments"
      className="flex flex-wrap items-center gap-1.5 px-3 pt-2.5"
    >
      {items.map((item) => (
        <div
          key={`${item.kind}:${item.id}`}
          className="flex max-w-56 items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-2 py-1 text-xs text-foreground"
        >
          {item.kind === 'image' && item.previewUrl ? (
            <Image
              src={item.previewUrl}
              alt={item.name}
              className="size-5 shrink-0 rounded-sm object-cover"
            />
          ) : item.kind === 'image' ? (
            <ImageIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : item.kind === 'directory' ? (
            <Folder className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : item.kind === 'pasted' ? (
            <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <File className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <span className="truncate">{item.name}</span>
          {item.meta ? (
            <span className="shrink-0 text-2xs text-muted-foreground">{item.meta}</span>
          ) : null}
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
        </div>
      ))}
    </div>
  );
});
