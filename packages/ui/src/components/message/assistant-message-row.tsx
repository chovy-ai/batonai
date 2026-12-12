import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Copy, GitFork, Reply } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { MarkdownContent } from '../markdown/markdown-content';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';

export type AssistantMessageStatus =
  | 'completed'
  | 'in_progress'
  | 'interrupted'
  | 'failed'
  | 'cancelled'
  | 'declined';

export interface AssistantMessageRowProps {
  readonly itemId?: string;
  readonly text: string;
  readonly streaming?: boolean;
  readonly status?: AssistantMessageStatus;
  readonly statusLabel?: string;
  readonly emptyResponseLabel?: string;
  readonly highlighted?: boolean;
  readonly alwaysShowMeta?: boolean;
  readonly forkBusy?: boolean;
  readonly cwd?: string;
  readonly timestamp?: string;
  readonly fullTimestamp?: string;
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
  readonly onRunShellCommand?: (command: string) => void;
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
}

export const AssistantMessageRow = memo(function AssistantMessageRow({
  itemId,
  text,
  streaming = false,
  status = 'completed',
  statusLabel,
  emptyResponseLabel = '(empty response)',
  highlighted = false,
  alwaysShowMeta = false,
  forkBusy = false,
  cwd,
  timestamp,
  fullTimestamp,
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
  onRunShellCommand,
  resolveWorkspaceImage,
}: AssistantMessageRowProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = usePersistCallback(() => {
    if (onCopy) {
      onCopy(text);
    } else {
      void navigator.clipboard?.writeText(text);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  });

  const handleQuote = usePersistCallback(() => {
    onQuote?.(text);
  });

  const isEmpty = !streaming && text.trim().length === 0;
  const showStatusBadge = !streaming && status !== 'completed' && status !== 'in_progress';
  const resolvedStatusLabel = statusLabel ?? status;

  return (
    <article
      data-slot="assistant-message-row"
      data-assistant-citation-source={itemId}
      data-thread-find-text="true"
      className={cn(
        'group/assistant flex flex-col gap-1.5 rounded-xl px-1 py-0.5',
        highlighted && 'bg-accent/40 ring-1 ring-ring',
      )}
    >
      {isEmpty ? (
        <p className="text-sm italic text-muted-foreground">{emptyResponseLabel}</p>
      ) : (
        <MarkdownContent
          text={text}
          streaming={streaming}
          streamingId={itemId}
          cwd={cwd}
          copyLabel={copyLabel}
          copiedLabel={copiedLabel}
          wrapLabel={wrapLabel}
          onOpenLink={onOpenLink}
          onPreviewImage={onPreviewImage}
          onRunShellCommand={onRunShellCommand}
          resolveWorkspaceImage={resolveWorkspaceImage}
        />
      )}

      <div className="flex items-center gap-1.5 pt-0.5 text-xs tabular-nums">
        {streaming ? <Spinner className="size-3 text-muted-foreground" /> : null}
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
              : 'opacity-0 focus-within:opacity-100 group-hover/assistant:opacity-100',
          )}
        >
          <SharedTooltipTrigger label={copied ? copiedLabel : copyLabel}>
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={copied ? copiedLabel : copyLabel}
              onClick={handleCopy}
            >
              {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
            </Button>
          </SharedTooltipTrigger>

          {onFork && !streaming ? (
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

          {onQuote && !streaming ? (
            <SharedTooltipTrigger label={quoteLabel}>
              <Button
                variant="ghost-muted"
                size="icon-xs"
                aria-label={quoteLabel}
                onClick={handleQuote}
              >
                <Reply className="size-3" />
              </Button>
            </SharedTooltipTrigger>
          ) : null}

          {timestamp && !streaming ? (
            <SharedTooltipTrigger label={fullTimestamp ?? timestamp}>
              <span className="pl-0.5 text-xs text-muted-foreground">{timestamp}</span>
            </SharedTooltipTrigger>
          ) : null}
        </div>
      </div>
    </article>
  );
});
