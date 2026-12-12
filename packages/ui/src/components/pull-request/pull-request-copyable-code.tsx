import { memo, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Copy } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface PullRequestCopyableCodeProps {
  readonly value: string;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly className?: string;
}

export const PullRequestCopyableCode = memo(function PullRequestCopyableCode({
  value,
  copyLabel,
  copiedLabel,
  className,
}: PullRequestCopyableCodeProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return undefined;
    }
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = usePersistCallback(() => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
    });
  });

  return (
    <SharedTooltipTrigger label={copied ? copiedLabel : copyLabel}>
      <button
        type="button"
        onClick={handleCopy}
        className={cn(
          'inline-flex max-w-48 cursor-pointer items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          className,
        )}
      >
        <span className="truncate">{value}</span>
        {copied ? (
          <Check aria-hidden className="size-3 shrink-0 text-success-foreground" />
        ) : (
          <Copy aria-hidden className="size-3 shrink-0 text-muted-foreground" />
        )}
      </button>
    </SharedTooltipTrigger>
  );
});
