import { memo } from 'react';
import { Check, Copy, GitFork, Reply } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface AssistantMessageFooterProps {
  readonly showStatusBadge: boolean;
  readonly resolvedStatusLabel: string;
  readonly alwaysShowMeta: boolean;
  readonly copied: boolean;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly forkLabel: string;
  readonly quoteLabel: string;
  readonly forkBusy: boolean;
  readonly timestamp?: string;
  readonly fullTimestamp?: string;
  readonly onCopy: () => void;
  readonly onFork?: () => void;
  readonly onQuote?: () => void;
}

export const AssistantMessageFooter = memo(function AssistantMessageFooter({
  showStatusBadge,
  resolvedStatusLabel,
  alwaysShowMeta,
  copied,
  copyLabel,
  copiedLabel,
  forkLabel,
  quoteLabel,
  forkBusy,
  timestamp,
  fullTimestamp,
  onCopy,
  onFork,
  onQuote,
}: AssistantMessageFooterProps) {
  const activeCopyLabel = copied ? copiedLabel : copyLabel;
  return (
    <div
      className={cn(
        'flex items-center gap-1.5 pt-0.5 text-xs tabular-nums transition-opacity duration-200',
        alwaysShowMeta || showStatusBadge
          ? 'opacity-100'
          : 'opacity-0 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/assistant:opacity-100',
      )}
    >
      {showStatusBadge ? (
        <span
          data-slot="assistant-status-badge"
          className="rounded-full border border-border/70 px-1.5 py-0.5 font-mono text-3xs text-muted-foreground"
        >
          {resolvedStatusLabel}
        </span>
      ) : null}
      <div
        className={cn(
          'flex items-center gap-1 transition-opacity duration-200',
          alwaysShowMeta
            ? 'opacity-100'
            : 'opacity-0 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/assistant:opacity-100',
        )}
      >
        <SharedTooltipTrigger label={activeCopyLabel}>
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={activeCopyLabel}
            onClick={onCopy}
          >
            {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
          </Button>
        </SharedTooltipTrigger>
        {onFork ? (
          <SharedTooltipTrigger label={forkLabel}>
            <Button
              variant="ghost-muted"
              size="icon-xs"
              disabled={forkBusy}
              aria-label={forkLabel}
              onClick={onFork}
            >
              <GitFork className={cn('size-3', forkBusy && 'animate-pulse')} />
            </Button>
          </SharedTooltipTrigger>
        ) : null}
        {onQuote ? (
          <SharedTooltipTrigger label={quoteLabel}>
            <Button variant="ghost-muted" size="icon-xs" aria-label={quoteLabel} onClick={onQuote}>
              <Reply className="size-3" />
            </Button>
          </SharedTooltipTrigger>
        ) : null}
        {timestamp ? (
          <SharedTooltipTrigger label={fullTimestamp ?? timestamp}>
            <span className="pl-0.5 text-xs text-muted-foreground">{timestamp}</span>
          </SharedTooltipTrigger>
        ) : null}
      </div>
    </div>
  );
});
