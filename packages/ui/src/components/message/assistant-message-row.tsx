import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Copy, Quote } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { MarkdownContent } from '../markdown/markdown-content';
import { Spinner } from '../spinner/spinner';

export interface AssistantMessageRowProps {
  readonly text: string;
  readonly streaming?: boolean;
  readonly highlighted?: boolean;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly quoteLabel?: string;
  readonly onCopy?: (text: string) => void;
  readonly onQuote?: (text: string) => void;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
}

export const AssistantMessageRow = memo(function AssistantMessageRow({
  text,
  streaming = false,
  highlighted = false,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  quoteLabel = 'Quote',
  onCopy,
  onQuote,
  onOpenLink,
  onPreviewImage,
}: AssistantMessageRowProps) {
  const handleCopy = usePersistCallback(() => {
    if (onCopy) {
      onCopy(text);
    } else {
      void navigator.clipboard?.writeText(text);
    }
  });

  const handleQuote = usePersistCallback(() => {
    onQuote?.(text.slice(0, 240));
  });

  return (
    <article
      data-slot="assistant-message-row"
      className={cn(
        'group flex flex-col gap-1.5 rounded-xl px-1 py-0.5',
        highlighted && 'bg-accent/40 ring-1 ring-ring',
      )}
    >
      <MarkdownContent
        text={text}
        copyLabel={copyLabel}
        copiedLabel={copiedLabel}
        onOpenLink={onOpenLink}
        onPreviewImage={onPreviewImage}
      />
      <div className="flex items-center gap-1">
        {streaming ? <Spinner className="size-3 text-muted-foreground" /> : null}
        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          <Button variant="ghost" size="icon-xs" aria-label={copyLabel} onClick={handleCopy}>
            <Copy className="size-3" />
          </Button>
          {onQuote ? (
            <Button variant="ghost" size="icon-xs" aria-label={quoteLabel} onClick={handleQuote}>
              <Quote className="size-3" />
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  );
});
