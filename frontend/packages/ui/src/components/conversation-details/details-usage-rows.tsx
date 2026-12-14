import { memo } from 'react';
import { RefreshCw } from '../../icons';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type {
  ConversationDetailsPanelLabels,
  DetailsUsageSummary,
  DetailsUsageWindow,
} from './conversation-details-types';
import {
  buildContextTooltipLines,
  deriveContextMetrics,
  formatResetCountdown,
  resolveContextTone,
  resolveLimitTone,
} from './details-usage-helpers';
import { DetailsUsageRow } from './details-usage-row';
import { ThreadDetailsControl } from './thread-details-control';
import { ThreadDetailsSection } from './thread-details-section';

export interface DetailsUsageRowsProps {
  readonly usage?: DetailsUsageSummary;
  readonly showContext: boolean;
  readonly showLimits: boolean;
  readonly labels: ConversationDetailsPanelLabels;
  readonly onRefreshUsage: () => void;
}

function renderWindowRow(
  win: DetailsUsageWindow,
  usage: DetailsUsageSummary,
  labels: ConversationDetailsPanelLabels,
  onRefreshUsage: () => void,
) {
  const remaining = Math.max(0, Math.min(100, Math.round(100 - win.usedPercent)));
  const resetInfo = win.resetsAt ? formatResetCountdown(win.resetsAt) : null;
  const leftText = labels.usageLeft?.replace('{left}', String(remaining)) ?? `${remaining}% left`;
  return (
    <DetailsUsageRow
      key={win.id}
      label={win.label}
      fill={remaining}
      tone={resolveLimitTone(remaining)}
      tick={win.paceRemainingPercent ?? null}
      value={`${remaining}%`}
      ariaValue={leftText}
      onClick={onRefreshUsage}
      tooltip={
        <>
          <span className="text-foreground">{`${win.label}: ${leftText}`}</span>
          {win.paceLabel ? <span className="text-muted-foreground">{win.paceLabel}</span> : null}
          {usage.plan ? <span className="text-muted-foreground">{usage.plan}</span> : null}
          {resetInfo ? (
            <span className="text-muted-foreground">
              {labels.usageResetsIn?.replace('{reset}', resetInfo) ?? `Resets in ${resetInfo}`}
            </span>
          ) : null}
          {usage.stale ? (
            <span className="text-warning-foreground">
              {labels.usageStale ?? 'Stale data — click to refresh'}
            </span>
          ) : null}
        </>
      }
    />
  );
}

export const DetailsUsageRows = memo(function DetailsUsageRows({
  usage,
  showContext,
  showLimits,
  labels,
  onRefreshUsage,
}: DetailsUsageRowsProps) {
  if (!usage) {
    return null;
  }
  const metrics = deriveContextMetrics(usage);
  const hasLimits = showLimits && (usage.windows.length > 0 || Boolean(usage.accountUnavailable));
  const contextLabel = labels.context ?? 'Context';
  const limitsTitle = labels.usageLimits ?? labels.usage;
  const showUnavailable = usage.accountUnavailable && usage.windows.length === 0;
  const showLimitsHeading = Boolean(usage.stale && usage.windows.length > 0);
  const contextTooltip = buildContextTooltipLines(
    usage,
    metrics.usedPercent,
    metrics.usedCompact,
    metrics.limitTokens,
    contextLabel,
    labels,
  );

  return (
    <>
      {showContext && metrics.hasContext ? (
        <ThreadDetailsSection
          headingId="conversation-details-context"
          title={contextLabel}
          showHeading={false}
          data-thread-details-compact-rows=""
        >
          <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 text-xs">
            <DetailsUsageRow
              label={contextLabel}
              fill={metrics.usedPercent}
              tone={resolveContextTone(metrics.usedPercent)}
              tick={metrics.autoCompactTick}
              muted
              value={metrics.contextValue}
              ariaValue={
                metrics.usedPercent !== null
                  ? `${metrics.usedPercent}% used`
                  : `${metrics.usedCompact} tokens used`
              }
              tooltip={
                <>
                  <span className="text-foreground">{contextTooltip.headline}</span>
                  {contextTooltip.details.map((line) => (
                    <span key={line} className="text-muted-foreground">
                      {line}
                    </span>
                  ))}
                </>
              }
            />
          </div>
        </ThreadDetailsSection>
      ) : null}

      {hasLimits ? (
        <ThreadDetailsSection
          headingId="conversation-details-limits"
          title={limitsTitle}
          showHeading={showLimitsHeading}
          data-thread-details-compact-rows=""
          actions={
            <SharedTooltipTrigger label={labels.refreshUsage} side="left">
              <ThreadDetailsControl
                part="icon"
                aria-label={labels.refreshUsage}
                onClick={onRefreshUsage}
              >
                <RefreshCw className="size-3.5 text-muted-foreground" />
              </ThreadDetailsControl>
            </SharedTooltipTrigger>
          }
        >
          <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 text-xs">
            {showUnavailable ? (
              <DetailsUsageRow
                label={limitsTitle}
                fill={null}
                tone={null}
                value={labels.usageUnavailable ?? 'Unavailable'}
                onClick={onRefreshUsage}
                tooltip={
                  <span className="text-foreground">
                    {labels.usageUnavailableHint ??
                      'Account usage limits are currently unavailable.'}
                  </span>
                }
              />
            ) : (
              usage.windows.map((win) => renderWindowRow(win, usage, labels, onRefreshUsage))
            )}
          </div>
        </ThreadDetailsSection>
      ) : null}
    </>
  );
});
