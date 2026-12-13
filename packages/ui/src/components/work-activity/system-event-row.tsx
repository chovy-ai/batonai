import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Bot, CircleAlert, CircleStop, GitFork, MessagesSquare, Minimize2 } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ActivityShimmerOverlay } from './activity-shimmer';
import { SystemEventNoticeRow } from './system-event-notice-row';

export interface SystemEventRowProps {
  readonly kind: 'compaction' | 'error' | 'interrupted' | 'lineage';
  readonly title: string;
  readonly detail?: string;
  readonly active?: boolean;
  readonly failed?: boolean;
  readonly lineageKind?: 'fork' | 'side' | 'subagent';
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly highlighted?: boolean;
}

function renderDividerIcon(
  kind: SystemEventRowProps['kind'],
  failed: boolean,
  lineageKind?: SystemEventRowProps['lineageKind'],
) {
  if (kind === 'interrupted') {
    return <CircleStop className="size-3 shrink-0" aria-hidden />;
  }
  if (kind === 'lineage') {
    if (lineageKind === 'side') {
      return <MessagesSquare className="size-3 shrink-0" aria-hidden />;
    }
    if (lineageKind === 'subagent') {
      return <Bot className="size-3 shrink-0" aria-hidden />;
    }
    return <GitFork className="size-3 shrink-0" aria-hidden />;
  }
  if (failed) {
    return <CircleAlert className="size-3 shrink-0" aria-hidden />;
  }
  return <Minimize2 className="size-3 shrink-0" aria-hidden />;
}

export const SystemEventRow = memo(function SystemEventRow({
  kind,
  title,
  detail,
  active = false,
  failed = false,
  lineageKind = 'fork',
  actionLabel,
  onAction,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  highlighted = false,
}: SystemEventRowProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = usePersistCallback(() => {
    const payload = detail ? `${title}\n${detail}` : title;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(payload).catch(() => undefined);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  });

  if (kind === 'error' || kind === 'interrupted') {
    return (
      <SystemEventNoticeRow
        kind={kind}
        title={title}
        detail={detail}
        highlighted={highlighted}
        copied={copied}
        copyLabel={copyLabel}
        copiedLabel={copiedLabel}
        onCopy={handleCopy}
      />
    );
  }

  const labelContent = (
    <>
      <span className="inline-flex items-center gap-1.5">
        {renderDividerIcon(kind, failed, lineageKind)}
        <span>{title}</span>
      </span>
      {detail ? <span className="max-w-80 truncate">{`·\u00a0${detail}`}</span> : null}
    </>
  );

  const lineTone = failed ? 'bg-destructive/30' : 'bg-border/70';

  return (
    <div
      data-slot="system-event-row"
      data-event-kind={kind}
      className={cn(
        'mx-auto flex w-full min-w-0 max-w-(--baton-chat-content-max-width) items-center gap-3 py-1 text-xs',
        failed ? 'text-destructive' : 'text-muted-foreground',
        highlighted && 'rounded-md bg-accent/40 px-2 ring-1 ring-ring',
      )}
    >
      <span aria-hidden className={cn('h-px flex-1', lineTone)} />
      {onAction ? (
        <SharedTooltipTrigger label={actionLabel ?? title} side="top">
          <button
            type="button"
            onClick={onAction}
            className="flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
          >
            {labelContent}
          </button>
        </SharedTooltipTrigger>
      ) : (
        <span className="relative flex min-w-0 items-center justify-center gap-1.5 overflow-hidden text-center">
          {labelContent}
          <ActivityShimmerOverlay active={active && kind === 'compaction'}>
            <span className="inline-flex items-center justify-center gap-1.5">{labelContent}</span>
          </ActivityShimmerOverlay>
        </span>
      )}
      <span aria-hidden className={cn('h-px flex-1', lineTone)} />
    </div>
  );
});
