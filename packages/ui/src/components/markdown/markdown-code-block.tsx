import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Copy, WrapText } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface MarkdownCodeBlockProps {
  readonly code: string;
  readonly language?: string;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly wrapLabel?: string;
}

export const MarkdownCodeBlock = memo(function MarkdownCodeBlock({
  code,
  language,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  wrapLabel = 'Toggle wrap',
}: MarkdownCodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);

  const handleCopy = usePersistCallback(() => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  });

  const handleToggleWrap = usePersistCallback(() => {
    setWrapped((prev) => !prev);
  });

  return (
    <div
      data-slot="markdown-code-block"
      data-language={language || 'text'}
      data-wrap={wrapped ? 'true' : 'false'}
      className="my-2.5 overflow-hidden rounded-lg border border-border/70 bg-secondary text-start leading-snug dark:border-transparent dark:bg-input/32"
    >
      <div className="flex items-center justify-between gap-2 pt-1.5 pr-1.5 pb-0 pl-3 select-none">
        <span className="truncate font-mono text-2xs text-muted-foreground">
          {language || 'text'}
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            variant={wrapped ? 'secondary' : 'ghost-muted'}
            size="icon-xs"
            aria-label={wrapLabel}
            aria-pressed={wrapped}
            onClick={handleToggleWrap}
          >
            <WrapText className="size-3" />
          </Button>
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
      <pre
        className={cn(
          'overflow-x-auto px-3 pt-1.5 pb-3 font-mono text-xs leading-relaxed text-foreground',
          wrapped && 'whitespace-pre-wrap break-words',
        )}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
});
