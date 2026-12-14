import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { MarkdownContent } from '../markdown/markdown-content';
import { AssistantMessageFooter } from './assistant-message-footer';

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
        <p className="text-sm leading-relaxed text-foreground/90">{emptyResponseLabel}</p>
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

      {!streaming ? (
        <AssistantMessageFooter
          showStatusBadge={showStatusBadge}
          resolvedStatusLabel={resolvedStatusLabel}
          alwaysShowMeta={alwaysShowMeta}
          copied={copied}
          copyLabel={copyLabel}
          copiedLabel={copiedLabel}
          forkLabel={forkLabel}
          quoteLabel={quoteLabel}
          forkBusy={forkBusy}
          timestamp={timestamp}
          fullTimestamp={fullTimestamp}
          onCopy={handleCopy}
          onFork={onFork}
          onQuote={onQuote ? handleQuote : undefined}
        />
      ) : null}
    </article>
  );
});
