import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { AntigravityLogo, Bot, ChevronRight, ClaudeLogo, OpenAIBlossom } from '../../icons';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup } from '../tooltip/tooltip-popup';
import { TooltipTrigger } from '../tooltip/tooltip-trigger';
import { LiveElapsedText } from './live-elapsed-text';
import { SubagentTooltipContent } from './subagent-tooltip-content';
import {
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
  readonly inspectLabel?: string;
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
    ? 'text-destructive'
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

export const SubagentRow = memo(function SubagentRow({
  id,
  title,
  provider,
  status,
  lastMessagePreview,
  rounds,
  startedAt,
  durationMs,
  highlighted = false,
  onNavigate,
  onInspect,
}: SubagentRowProps) {
  const meta = resolveSubagentStatusMeta(status);
  const handleOpen = usePersistCallback(() => (onNavigate ?? onInspect)?.(id));
  const detail = lastMessagePreview?.trim() || undefined;
  const isClickable = Boolean(onNavigate || onInspect);
  const showTrailingStatus = Boolean(detail && status !== 'completed');

  const rowContent = (
    <>
      <span
        aria-hidden
        className="relative inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted ring-2 ring-background"
      >
        {renderProviderIcon(provider)}
        <span
          data-subagent-status={status}
          className={cn(
            'absolute -right-px -bottom-px size-2 rounded-full ring-2 ring-background',
            meta.dotClass,
            meta.running && 'animate-status-pulse',
          )}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span
            ref={meta.running ? observeVisibleAnimation : undefined}
            className={cn(
              'min-w-0 truncate text-xs font-medium text-foreground',
              meta.running && 'live-tool-shine',
            )}
          >
            {title}
          </span>
        </span>
        {renderDetailLine(detail, meta)}
      </span>
      {showTrailingStatus ? (
        <span
          className={cn(
            'shrink-0 text-xs',
            meta.failed ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {meta.label}
        </span>
      ) : null}
      <LiveElapsedText startedAt={startedAt} running={meta.running} durationMs={durationMs} />
      {isClickable ? (
        <ChevronRight
          aria-hidden
          className="size-3.5 shrink-0 text-muted-foreground/60 transition-colors group-hover/subagent:text-foreground"
        />
      ) : null}
    </>
  );

  const rowClassName = cn(
    'group/subagent flex w-full min-w-0 items-center gap-2.5 rounded-md px-2 py-1.5 text-left',
    highlighted && 'bg-accent/50 ring-1 ring-ring',
  );

  return (
    <Tooltip>
      <TooltipTrigger
        delay={200}
        render={
          isClickable ? (
            <button
              type="button"
              data-slot="subagent-row"
              aria-description={meta.label}
              onClick={handleOpen}
              className={cn(
                rowClassName,
                'cursor-pointer transition-colors hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70',
              )}
            >
              {rowContent}
            </button>
          ) : (
            <div data-slot="subagent-row" aria-description={meta.label} className={rowClassName}>
              {rowContent}
            </div>
          )
        }
      />
      <TooltipPopup variant="glass" side="top" className="w-72 p-1.5">
        <SubagentTooltipContent
          title={title}
          label={meta.label}
          provider={provider}
          rounds={rounds}
          detail={detail}
        />
      </TooltipPopup>
    </Tooltip>
  );
});
