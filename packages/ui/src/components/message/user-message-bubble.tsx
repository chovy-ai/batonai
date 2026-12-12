import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Copy, File, Folder } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Image } from '../image/image';

export interface UserMessageAttachment {
  readonly id: string;
  readonly name: string;
  readonly isImage: boolean;
  readonly url?: string;
}

export interface UserMessagePathRef {
  readonly path: string;
  readonly kind: 'file' | 'directory';
}

export interface UserMessageBubbleProps {
  readonly text: string;
  readonly attachments?: readonly UserMessageAttachment[];
  readonly paths?: readonly UserMessagePathRef[];
  readonly steered?: boolean;
  readonly steeredLabel?: string;
  readonly copyLabel?: string;
  readonly highlighted?: boolean;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onCopy?: (text: string) => void;
}

export const UserMessageBubble = memo(function UserMessageBubble({
  text,
  attachments = [],
  paths = [],
  steered = false,
  steeredLabel = 'Steered',
  copyLabel = 'Copy',
  highlighted = false,
  onPreviewImage,
  onCopy,
}: UserMessageBubbleProps) {
  const handleCopy = usePersistCallback(() => {
    if (onCopy) {
      onCopy(text);
    } else {
      void navigator.clipboard?.writeText(text);
    }
  });

  const handleImageClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const src = event.currentTarget.dataset.src;
    const alt = event.currentTarget.dataset.alt;
    if (src && onPreviewImage) {
      onPreviewImage(src, alt);
    }
  });

  return (
    <div data-slot="user-message-bubble" className="group flex flex-col items-end gap-1">
      <div
        className={cn(
          'max-w-[85%] rounded-2xl border border-border bg-secondary/70 px-3.5 py-2.5 text-sm leading-relaxed text-foreground shadow-2xs',
          highlighted && 'ring-2 ring-ring',
        )}
      >
        {steered ? (
          <div className="mb-1">
            <Badge variant="outline" size="sm">
              {steeredLabel}
            </Badge>
          </div>
        ) : null}

        {attachments.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((file) =>
              file.isImage && file.url ? (
                <button
                  key={file.id}
                  type="button"
                  data-src={file.url}
                  data-alt={file.name}
                  onClick={handleImageClick}
                  className="overflow-hidden rounded-lg border border-border"
                >
                  <Image src={file.url} alt={file.name} className="size-16 object-cover" />
                </button>
              ) : (
                <span
                  key={file.id}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-background/80 px-2 py-0.5 text-2xs"
                >
                  <File className="size-3 text-muted-foreground" aria-hidden />
                  <span className="max-w-40 truncate">{file.name}</span>
                </span>
              ),
            )}
          </div>
        ) : null}

        {paths.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1">
            {paths.map((item) => (
              <span
                key={item.path}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-background/80 px-1.5 py-0.5 font-mono text-2xs text-muted-foreground"
              >
                {item.kind === 'directory' ? (
                  <Folder className="size-3" aria-hidden />
                ) : (
                  <File className="size-3" aria-hidden />
                )}
                <span className="max-w-48 truncate">{item.path}</span>
              </span>
            ))}
          </div>
        ) : null}

        {text ? <div className="whitespace-pre-wrap break-words">{text}</div> : null}
      </div>

      <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <Button variant="ghost" size="icon-xs" aria-label={copyLabel} onClick={handleCopy}>
          <Copy className="size-3" />
        </Button>
      </div>
    </div>
  );
});
