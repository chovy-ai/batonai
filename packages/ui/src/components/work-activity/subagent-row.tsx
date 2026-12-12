import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  AntigravityLogo,
  ArrowUpRight,
  Bot,
  ChevronRight,
  ClaudeLogo,
  OpenAIBlossom,
} from '../../icons';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';
import { Button } from '../button/button';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { LiveElapsedText } from './live-elapsed-text';
import {
  buildSubagentTooltip,
  resolveProviderBrand,
  resolveSubagentStatusMeta,
  type SubagentRowStatus,
  type SubagentStatusMeta,
} from './subagent-visuals';

export interface SubagentRowProps {
  readonly id: string;
  readonly title: string;
  readonly provider?: string;
  readonly status: SubagentRowStatus;
  readonly lastMessagePreview?: string;
  readonly rounds?: number;
  readonly startedAt?: string;
  readonly durationMs?: number;
  readonly inspectLabel: string;
  readonly highlighted?: boolean;
  readonly onNavigate?: (id: string) => void;
  readonly onInspect?: (id: string) => void;
}

function renderProviderIcon(provider?: string) {
  switch (resolveProviderBrand(provider)) {
    case 'claude':
      return <ClaudeLogo size={14} aria-hidden />;
    case 'openai':
      return <OpenAIBlossom size={14} aria-hidden />;
    case 'antigravity':
      return <AntigravityLogo size={14} aria-hidden />;
    default:
      return <Bot className="size-3.5 text-icon-muted" aria-hidden />;
  }
}

function renderDetailLine(detail: string | undefined, meta: SubagentStatusMeta) {
  const toneClass = meta.failed
    ? 'text-error-foreground'
    : meta.waiting
      ? 'text-warning-foreground'
      : 'text-muted-foreground';
  const isPath = Boolean(detail?.includes('/') && !detail.includes(' '));
  return (
    <span className={cn('block text-2xs leading-relaxed', toneClass)}>
      {detail ? (
        isPath ? (
          <MiddleTruncate value={detail} showTitle={false} className="flex" />
        ) : (
          <span className="block truncate">{detail}</span>
        )
      ) : (
        meta.label
      )}
    </span>
  );
}

function renderTrailingAction(
  inspectLabel: string,
  onInspect: ((id: string) => void) | undefined,
  onNavigate: ((id: string) => void) | undefined,
  handleInspectClick: (event: MouseEvent<HTMLButtonElement>) => void,
) {
  if (onInspect) {
    return (
      <Button
        variant="ghost-muted"
        size="xs"
        onClick={handleInspectClick}
        className="h-6 shrink-0 gap-1 px-1.5 text-xs"
      >
        <span>{inspectLabel}</span>
        <ArrowUpRight className="size-3" aria-hidden />
      </Button>
    );
  }
  if (!onNavigate) {
    return null;
  }
  return (
    <ChevronRight
      aria-hidden
      className="size-3.5 shrink-0 text-muted-foreground/60 transition-colors group-hover/subagent:text-foreground"
    />
  );
}

export const SubagentRow = memo(function SubagentRow({
  id,
  title,
  provider,
  status,
  lastMessagePreview,
  rounds,
  startedAt,
  durationMs,
  inspectLabel,
  highlighted = false,
  onNavigate,
  onInspect,
}: SubagentRowProps) {
  const meta = resolveSubagentStatusMeta(status);
  const handleRowClick = usePersistCallback(() => (onNavigate ?? onInspect)?.(id));
  const handleInspectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onInspect?.(id);
  });

  const detail = lastMessagePreview?.trim() || undefined;
  const tooltipText = buildSubagentTooltip({
    title,
    provider,
    statusLabel: meta.label,
    rounds,
    detail,
  });
  const isClickable = Boolean(onNavigate || onInspect);

  return (
    <div
      data-slot="subagent-row"
      className={cn(
        'group/subagent flex min-h-8 min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-accent/35',
        highlighted && 'bg-accent/50 ring-1 ring-ring',
      )}
    >
      <SharedTooltipTrigger label={tooltipText} side="top" className="max-w-sm">
        <button
          type="button"
          disabled={!isClickable}
          onClick={isClickable ? handleRowClick : undefined}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70',
            isClickable && 'cursor-pointer',
          )}
        >
          <span
            aria-hidden
            className="relative flex size-6 shrink-0 items-center justify-center rounded-full border border-border/70 bg-secondary/70"
          >
            {renderProviderIcon(provider)}
            <span
              data-subagent-status={status}
              className={cn(
                'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-background',
                meta.dotClass,
                meta.running && 'animate-status-pulse',
              )}
            />
          </span>

          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-1.5">
              <span
                ref={meta.running ? observeVisibleAnimation : undefined}
                className={cn(
                  'min-w-0 truncate text-xs font-medium text-foreground',
                  meta.running && 'live-tool-shine',
                )}
              >
                {title}
              </span>
              {provider ? (
                <span className="shrink-0 font-mono text-2xs text-muted-foreground">
                  {provider}
                </span>
              ) : null}
              {rounds !== undefined && rounds > 0 ? (
                <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                  {`${rounds}r`}
                </span>
              ) : null}
            </span>
            {renderDetailLine(detail, meta)}
          </span>
        </button>
      </SharedTooltipTrigger>

      <LiveElapsedText startedAt={startedAt} running={meta.running} durationMs={durationMs} />
      {renderTrailingAction(inspectLabel, onInspect, onNavigate, handleInspectClick)}
    </div>
  );
});
