import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Copy, GitFork, Reply } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { MarkdownContent } from '../markdown/markdown-content';
import { Spinner } from '../spinner/spinner';

export interface AssistantMessageRowProps {
  readonly text: string;
  readonly streaming?: boolean;
  readonly highlighted?: boolean;
  readonly alwaysShowMeta?: boolean;
  readonly timestamp?: string;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly quoteLabel?: string;
  readonly forkLabel?: string;
  readonly wrapLabel?: string;
  readonly onCopy?: (text: string) => void;
  readonly onQuote?: (text: string) => void;
  readonly onFork?: () => void;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
}

export const AssistantMessageRow = memo(function AssistantMessageRow({
  text,
  streaming = false,
  highlighted = false,
  alwaysShowMeta = false,
  timestamp,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  quoteLabel = 'Reply',
  forkLabel = 'Fork from here',
  wrapLabel,
  onCopy,
  onQuote,
  onFork,
  onOpenLink,
  onPreviewImage,
}: AssistantMessageRowProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = usePersistCallback(() => {
    if (onCopy) {
      onCopy(text);
    } else {
      void navigator.clipboard?.writeText(text);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  });

  const handleQuote = usePersistCallback(() => {
    onQuote?.(text.slice(0, 240));
  });

  return (
    <article
      data-slot="assistant-message-row"
      className={cn(
        'group/assistant flex flex-col gap-1.5 rounded-xl px-1 py-0.5',
        highlighted && 'bg-accent/40 ring-1 ring-ring',
      )}
    >
      <MarkdownContent
        text={text}
        copyLabel={copyLabel}
        copiedLabel={copiedLabel}
        wrapLabel={wrapLabel}
        onOpenLink={onOpenLink}
        onPreviewImage={onPreviewImage}
      />
      <div className="flex items-center gap-1.5 pt-0.5 text-xs tabular-nums">
        {streaming ? <Spinner className="size-3 text-muted-foreground" /> : null}
        <div
          className={cn(
            'flex items-center gap-1 transition-opacity duration-200',
            alwaysShowMeta
              ? 'opacity-100'
              : 'opacity-0 focus-within:opacity-100 group-hover/assistant:opacity-100',
          )}
        >
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={copied ? copiedLabel : copyLabel}
            onClick={handleCopy}
          >
            {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
          </Button>
          {onFork && !streaming ? (
            <Button variant="ghost-muted" size="icon-xs" aria-label={forkLabel} onClick={onFork}>
              <GitFork className="size-3" />
            </Button>
          ) : null}
          {onQuote && !streaming ? (
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={quoteLabel}
              onClick={handleQuote}
            >
              <Reply className="size-3" />
            </Button>
          ) : null}
          {timestamp && !streaming ? (
            <span className="pl-0.5 text-xs text-muted-foreground">{timestamp}</span>
          ) : null}
        </div>
      </div>
    </article>
  );
});
