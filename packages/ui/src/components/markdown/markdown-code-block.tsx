import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Copy } from '../../icons';
import { Button } from '../button/button';

export interface MarkdownCodeBlockProps {
  readonly code: string;
  readonly language?: string;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
}

export const MarkdownCodeBlock = memo(function MarkdownCodeBlock({
  code,
  language,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
}: MarkdownCodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = usePersistCallback(() => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  });

  return (
    <div
      data-slot="markdown-code-block"
      className="my-2 overflow-hidden rounded-lg border border-border bg-muted/40"
    >
      <div className="flex items-center justify-between border-b border-border/70 px-3 py-1 text-2xs text-muted-foreground">
        <span className="font-mono">{language || 'text'}</span>
        <Button
          variant="ghost"
          size="xs"
          onClick={handleCopy}
          className="h-5 gap-1 px-1.5 text-2xs"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          <span>{copied ? copiedLabel : copyLabel}</span>
        </Button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  );
});
