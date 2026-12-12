import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  Bot,
  Check,
  CircleAlert,
  CircleStop,
  Copy,
  GitFork,
  MessagesSquare,
  Minimize2,
} from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ActivityShimmerOverlay } from './activity-shimmer';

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

  if (kind === 'error') {
    return (
      <div
        role="alert"
        data-slot="system-event-row"
        data-event-kind="error"
        className={cn(
          'my-1.5 flex min-w-0 items-start gap-2 rounded-lg border border-error/30 bg-error-surface/50 px-3 py-2 text-xs text-error-foreground',
          highlighted && 'ring-1 ring-ring',
        )}
      >
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="font-medium text-destructive">{title}</div>
          {detail ? (
            <p className="whitespace-pre-wrap wrap-anywhere leading-relaxed text-error-foreground select-text">
              {detail}
            </p>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="xs"
          aria-label={copied ? copiedLabel : copyLabel}
          onClick={handleCopy}
          className="h-6 shrink-0 gap-1 px-1.5 text-2xs text-error-foreground hover:bg-error/10"
        >
          {copied ? (
            <Check className="size-3" aria-hidden />
          ) : (
            <Copy className="size-3" aria-hidden />
          )}
          <span>{copied ? copiedLabel : copyLabel}</span>
        </Button>
      </div>
    );
  }

  const labelContent = (
    <>
      <span className="inline-flex items-center gap-1.5 font-medium">
        {renderDividerIcon(kind, failed, lineageKind)}
        <span>{title}</span>
      </span>
      {detail ? <span className="max-w-80 truncate opacity-75">{`·\u00a0${detail}`}</span> : null}
    </>
  );

  return (
    <div
      data-slot="system-event-row"
      data-event-kind={kind}
      className={cn(
        'flex min-w-0 items-center gap-2 py-2 text-2xs text-muted-foreground',
        failed && 'text-destructive',
        highlighted && 'rounded-md bg-accent/40 px-2 ring-1 ring-ring',
      )}
    >
      <span aria-hidden className="h-px flex-1 bg-border/70" />
      {onAction ? (
        <SharedTooltipTrigger label={actionLabel ?? title} side="top">
          <button
            type="button"
            aria-label={actionLabel ?? title}
            onClick={onAction}
            className="flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
          >
            {labelContent}
          </button>
        </SharedTooltipTrigger>
      ) : (
        <span className="flex min-w-0 flex-wrap items-center justify-center rounded-full px-2 py-0.5 text-center">
          <span className="relative inline-flex items-center justify-center gap-1.5 overflow-hidden">
            {labelContent}
            <ActivityShimmerOverlay active={active && kind === 'compaction'}>
              <span className="inline-flex items-center justify-center gap-1.5">
                {labelContent}
              </span>
            </ActivityShimmerOverlay>
          </span>
        </span>
      )}
      <span aria-hidden className="h-px flex-1 bg-border/70" />
    </div>
  );
});
