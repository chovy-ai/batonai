import { useVirtualizer } from '@tanstack/react-virtual';
import { memo, useMemo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, RotateCcw } from '../../icons';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { PullRequestCheckRunRow, type PullRequestCheckRunView } from './pull-request-check-run-row';
import { PullRequestChecksBadge } from './pull-request-checks-badge';
import type { PullRequestChecksKind } from './pull-request-presentation';

const STATUS_PRIORITY: Record<PullRequestChecksKind, number> = {
  failed: 0,
  running: 1,
  pending: 2,
  cancelled: 3,
  passed: 4,
  none: 5,
};

export interface PullRequestChecksPopoverLabels {
  readonly heading: string;
  readonly summaryText: string;
  readonly emptyText: string;
  readonly rerunFailed: string;
  readonly rerunAll: string;
  readonly viewLog: string;
  readonly details: string;
}

export interface PullRequestChecksPopoverProps {
  readonly status: PullRequestChecksKind;
  readonly checks: readonly PullRequestCheckRunView[];
  readonly hasFailed: boolean;
  readonly busy?: boolean;
  readonly labels: PullRequestChecksPopoverLabels;
  readonly onRerunFailed?: () => void;
  readonly onRerunAll?: () => void;
  readonly onViewLog?: (jobId: number, checkName: string) => void;
  readonly onOpenDetails?: (url: string) => void;
}

export const PullRequestChecksPopover = memo(function PullRequestChecksPopover({
  status,
  checks,
  hasFailed,
  busy = false,
  labels,
  onRerunFailed,
  onRerunAll,
  onViewLog,
  onOpenDetails,
}: PullRequestChecksPopoverProps) {
  const listRef = useRef<HTMLDivElement | null>(null);

  const sortedChecks = useMemo(
    () =>
      [...checks].sort(
        (left, right) =>
          STATUS_PRIORITY[left.status] - STATUS_PRIORITY[right.status] ||
          left.name.localeCompare(right.name),
      ),
    [checks],
  );

  const estimateSize = usePersistCallback(() => 34);
  const getItemKey = usePersistCallback((index: number) => sortedChecks[index]?.id ?? index);

  const virtualizer = useVirtualizer({
    count: sortedChecks.length,
    getScrollElement: () => listRef.current,
    estimateSize,
    getItemKey,
    overscan: 6,
  });

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button size="xs" variant="outline" className="max-w-full gap-1.5">
            <PullRequestChecksBadge status={status} />
            <span className="truncate text-xs">{labels.summaryText}</span>
            <ChevronDown aria-hidden className="size-3 shrink-0 text-muted-foreground" />
          </Button>
        }
      />
      <PopoverPopup align="start" side="bottom" className="w-96 max-w-[90vw] p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-foreground">{labels.heading}</p>
            <p className="text-xs text-muted-foreground">{labels.summaryText}</p>
          </div>
          {checks.length > 0 && (onRerunFailed || onRerunAll) ? (
            <div className="flex shrink-0 items-center gap-1">
              {hasFailed && onRerunFailed ? (
                <Button size="xs" variant="outline" disabled={busy} onClick={onRerunFailed}>
                  <RotateCcw aria-hidden className="size-3" />
                  <span>{labels.rerunFailed}</span>
                </Button>
              ) : null}
              {onRerunAll ? (
                <Button size="xs" variant="ghost" disabled={busy} onClick={onRerunAll}>
                  <span>{labels.rerunAll}</span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        {sortedChecks.length === 0 ? (
          <p className="py-2 text-xs text-muted-foreground">{labels.emptyText}</p>
        ) : (
          <div ref={listRef} className="max-h-64 overflow-y-auto">
            <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
              {virtualizer.getVirtualItems().map((row) => {
                const check = sortedChecks[row.index];
                if (!check) {
                  return null;
                }
                return (
                  <div
                    key={row.key}
                    data-index={row.index}
                    ref={virtualizer.measureElement}
                    className="absolute top-0 left-0 w-full"
                    style={{ transform: `translateY(${row.start}px)` }}
                  >
                    <PullRequestCheckRunRow
                      check={check}
                      viewLogLabel={labels.viewLog}
                      detailsLabel={labels.details}
                      onViewLog={onViewLog}
                      onOpenDetails={onOpenDetails}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </PopoverPopup>
    </Popover>
  );
});
