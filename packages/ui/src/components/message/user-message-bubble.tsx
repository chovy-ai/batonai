import { type MouseEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, ChevronDown, ChevronUp, Copy, File, Folder } from '../../icons';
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
  readonly copiedLabel?: string;
  readonly expandLabel?: string;
  readonly collapseLabel?: string;
  readonly timestamp?: string;
  readonly highlighted?: boolean;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onCopy?: (text: string) => void;
}

const FOLD_CHAR_LIMIT = 650;
const FOLD_LINE_LIMIT = 10;
const EMPTY_ATTACHMENTS: readonly UserMessageAttachment[] = [];
const EMPTY_PATHS: readonly UserMessagePathRef[] = [];

export const UserMessageBubble = memo(function UserMessageBubble({
  text,
  attachments = EMPTY_ATTACHMENTS,
  paths = EMPTY_PATHS,
  steered = false,
  steeredLabel = 'Steered',
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  expandLabel = 'Show more',
  collapseLabel = 'Show less',
  timestamp,
  highlighted = false,
  onPreviewImage,
  onCopy,
}: UserMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const trimmed = text.trim();
  const lineCount = trimmed ? trimmed.split('\n').length : 0;
  const foldable = trimmed.length > FOLD_CHAR_LIMIT || lineCount > FOLD_LINE_LIMIT;

  const handleCopy = usePersistCallback(() => {
    if (onCopy) {
      onCopy(trimmed);
    } else {
      void navigator.clipboard?.writeText(trimmed);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  });

  const handleToggleExpand = usePersistCallback(() => setExpanded((prev) => !prev));

  const handleImageClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const src = event.currentTarget.dataset.src;
    const alt = event.currentTarget.dataset.alt;
    if (src && onPreviewImage) {
      onPreviewImage(src, alt);
    }
  });

  return (
    <div data-slot="user-message-bubble" className="group/user flex flex-col items-end gap-1">
      <div
        className={cn(
          'max-w-[85%] rounded-2xl bg-message px-3.5 py-2.5 text-sm leading-relaxed text-message-foreground',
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
                  className="cursor-zoom-in overflow-hidden rounded-lg border border-border/70"
                >
                  <Image src={file.url} alt={file.name} className="size-16 object-cover" />
                </button>
              ) : (
                <span
                  key={file.id}
                  className="inline-flex items-center gap-1 rounded-md bg-background/70 px-2 py-0.5 text-2xs"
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
                className="inline-flex items-center gap-1 rounded-md bg-background/70 px-1.5 py-0.5 font-mono text-2xs text-muted-foreground"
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

        {trimmed ? (
          <div
            className={cn(
              'whitespace-pre-wrap break-words',
              foldable && !expanded && 'line-clamp-8',
            )}
          >
            {trimmed}
          </div>
        ) : null}

        {foldable ? (
          <button
            type="button"
            onClick={handleToggleExpand}
            className="mt-1.5 inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {expanded ? (
              <ChevronUp className="size-3.5" aria-hidden />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden />
            )}
            <span>{expanded ? collapseLabel : expandLabel}</span>
          </button>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5 text-xs tabular-nums opacity-0 transition-opacity duration-200 focus-within:opacity-100 group-hover/user:opacity-100">
        {timestamp ? <span className="text-muted-foreground">{timestamp}</span> : null}
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={copied ? copiedLabel : copyLabel}
          onClick={handleCopy}
        >
          {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
        </Button>
      </div>
    </div>
  );
});
