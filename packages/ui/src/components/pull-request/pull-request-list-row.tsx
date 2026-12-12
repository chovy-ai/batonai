import { type FocusEvent, type MouseEvent, memo, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { PullRequestChangeBreakdownStat } from './pull-request-change-breakdown';
import { PullRequestChecksBadge } from './pull-request-checks-badge';
import { PullRequestDiffStat } from './pull-request-diff-stat';
import { PullRequestListRowChecks } from './pull-request-list-row-checks';
import { PullRequestListRowContextMenu } from './pull-request-list-row-context-menu';
import { PullRequestListRowMeta } from './pull-request-list-row-meta';
import type {
  PullRequestListRowItem,
  PullRequestListRowLabels,
  PullRequestListRowProps,
} from './pull-request-list-row-types';
import { PullRequestReviewBadge } from './pull-request-review-badge';
import {
  type PullRequestSpeedActionKind,
  PullRequestSpeedActions,
} from './pull-request-speed-actions';
import { PullRequestStatusIcon } from './pull-request-status-icon';

export type { PullRequestListRowItem, PullRequestListRowLabels, PullRequestListRowProps };

export const PullRequestListRow = memo(function PullRequestListRow({
  item,
  labels,
  selected,
  showRepo = true,
  locale = 'en-US',
  checks,
  loadingChecks = false,
  closing = false,
  sweeping = false,
  onSelect,
  onIntent,
  onLoadChecks,
  onCopyLink,
  onOpenExternal,
  onSpeedAction,
  onCloseSweepStart,
}: PullRequestListRowProps) {
  const numberRef = useRef<HTMLSpanElement | null>(null);
  const [contextPoint, setContextPoint] = useState<{
    readonly x: number;
    readonly y: number;
  } | null>(null);

  const handleSelect = usePersistCallback(() => onSelect(item));
  const handlePointerEnter = usePersistCallback(() => onIntent?.(item));
  const handlePointerLeave = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.currentTarget !== document.activeElement) {
      onIntent?.(null);
    }
  });
  const handleFocus = usePersistCallback(() => onIntent?.(item));
  const handleBlur = usePersistCallback((event: FocusEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.matches(':hover')) {
      onIntent?.(null);
    }
  });
  const handleLoadChecks = usePersistCallback(() => onLoadChecks?.(item));
  const handleNumberContextMenu = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (!item.htmlUrl || (!onCopyLink && !onOpenExternal)) {
      return;
    }
    const rect = numberRef.current?.getBoundingClientRect();
    if (
      !rect ||
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setContextPoint({ x: event.clientX, y: event.clientY });
  });
  const handleCloseContext = usePersistCallback(() => setContextPoint(null));
  const handleSpeedAction = usePersistCallback((action: PullRequestSpeedActionKind) => {
    onSpeedAction?.(item, action);
  });
  const handleSweepStart = usePersistCallback((event: PointerEvent) => {
    onCloseSweepStart?.(item, event);
  });

  const checksPopoverLabels = useMemo(
    () => ({
      statusLabel: labels.checksLabel ?? '',
      loadingText: labels.checksLoadingText ?? 'Loading checks…',
      emptyText: labels.checksEmptyText ?? 'No checks reported',
      detailsLabel: labels.checkDetailsLabel ?? 'Details',
    }),
    [labels],
  );

  return (
    <div
      data-pull-request-key={item.id}
      className={cn(
        'group/pr-row relative flex items-center rounded-md [content-visibility:auto] [contain-intrinsic-block-size:56.5px]',
        selected
          ? 'bg-accent forced-colors:outline-2 forced-colors:outline-solid forced-colors:-outline-offset-2'
          : 'hover:bg-accent/60',
      )}
    >
      <button
        type="button"
        aria-current={selected ? 'true' : undefined}
        aria-label={`#${item.number} ${item.title}`}
        onClick={handleSelect}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onContextMenu={handleNumberContextMenu}
        className="absolute inset-0 cursor-pointer rounded-md focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
      />
      <div className="pointer-events-none relative flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left">
        <PullRequestStatusIcon
          status={item.status}
          isDraft={item.isDraft}
          hasConflicts={item.hasConflicts}
          label={labels.statusLabel}
          conflictLabel={labels.conflictLabel}
          className="mt-0.75 self-start"
        />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span
              ref={numberRef}
              className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums"
            >
              {`#${item.number}`}
            </span>
            <span className="min-w-0 truncate text-sm text-foreground">{item.title}</span>
            <span className="pointer-events-auto relative z-10 flex shrink-0 items-center gap-1 text-2xs">
              {onLoadChecks || checks !== undefined ? (
                <PullRequestListRowChecks
                  status={item.checksStatus}
                  checks={checks}
                  loading={loadingChecks}
                  labels={checksPopoverLabels}
                  onOpen={handleLoadChecks}
                  onOpenDetails={onOpenExternal}
                />
              ) : (
                <PullRequestChecksBadge status={item.checksStatus} label={labels.checksLabel} />
              )}
              <PullRequestReviewBadge status={item.reviewStatus} label={labels.reviewLabel} />
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-1.5 text-2xs">
              {labels.breakdownLabels ? (
                <PullRequestChangeBreakdownStat
                  additions={item.additions}
                  deletions={item.deletions}
                  labels={labels.breakdownLabels}
                  className="font-mono"
                />
              ) : (
                <PullRequestDiffStat additions={item.additions} deletions={item.deletions} />
              )}
            </span>
          </span>
          <PullRequestListRowMeta
            item={item}
            showRepo={showRepo}
            locale={locale}
            matchedElsewhereLabel={labels.matchedElsewhereLabel}
          />
        </span>
      </div>
      {onSpeedAction && labels.speedActions ? (
        <div className="relative z-10 shrink-0">
          <PullRequestSpeedActions
            itemId={item.id}
            number={item.number}
            status={item.status}
            isDraft={item.isDraft}
            closing={closing}
            sweeping={sweeping}
            labels={labels.speedActions}
            onAction={handleSpeedAction}
            onCloseSweepStart={onCloseSweepStart ? handleSweepStart : undefined}
          />
        </div>
      ) : null}
      <PullRequestListRowContextMenu
        point={contextPoint}
        htmlUrl={item.htmlUrl}
        copyLinkLabel={labels.copyLink}
        openExternalLabel={labels.openExternal}
        onClose={handleCloseContext}
        onCopyLink={onCopyLink}
        onOpenExternal={onOpenExternal}
      />
    </div>
  );
});
