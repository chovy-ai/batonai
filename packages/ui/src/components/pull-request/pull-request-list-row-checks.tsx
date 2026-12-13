import { useVirtualizer } from '@tanstack/react-virtual';
import { type MouseEvent, memo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { PullRequestCheckRunRow, type PullRequestCheckRunView } from './pull-request-check-run-row';
import { PullRequestChecksBadge } from './pull-request-checks-badge';
import type { PullRequestChecksKind } from './pull-request-presentation';

export interface PullRequestListRowChecksLabels {
  readonly statusLabel: string;
  readonly loadingText: string;
  readonly emptyText: string;
  readonly detailsLabel: string;
}

export interface PullRequestListRowChecksProps {
  readonly status: PullRequestChecksKind;
  readonly checks?: readonly PullRequestCheckRunView[];
  readonly loading?: boolean;
  readonly labels: PullRequestListRowChecksLabels;
  readonly onOpen?: () => void;
  readonly onOpenDetails?: (url: string) => void;
}

export const PullRequestListRowChecks = memo(function PullRequestListRowChecks({
  status,
  checks,
  loading = false,
  labels,
  onOpen,
  onOpenDetails,
}: PullRequestListRowChecksProps) {
  const [open, setOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const items = checks ?? [];

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 36,
    overscan: 6,
  });

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      onOpen?.();
    }
  });

  const handleStopPropagation = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    event.stopPropagation();
  });

  if (status === 'none') {
    return null;
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        aria-label={labels.statusLabel}
        className="inline-flex shrink-0 cursor-pointer items-center rounded-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
        onClick={handleStopPropagation}
      >
        <PullRequestChecksBadge status={status} />
      </PopoverTrigger>
      <PopoverPopup
        align="start"
        side="bottom"
        className="w-80 max-w-[90vw] p-3"
        onClick={handleStopPropagation}
      >
        <p className="mb-2 text-sm font-medium text-foreground">{labels.statusLabel}</p>
        {loading && items.length === 0 ? (
          <p className="text-xs text-muted-foreground">{labels.loadingText}</p>
        ) : items.length === 0 ? (
          <p className="text-xs text-muted-foreground">{labels.emptyText}</p>
        ) : (
          <div ref={scrollRef} className="-me-2 max-h-60 overflow-y-auto pe-2">
            <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const check = items[virtualRow.index];
                if (!check) {
                  return null;
                }
                return (
                  <div
                    key={check.id}
                    data-index={virtualRow.index}
                    ref={virtualizer.measureElement}
                    className="absolute top-0 left-0 w-full"
                    style={{ transform: `translateY(${virtualRow.start}px)` }}
                  >
                    <PullRequestCheckRunRow
                      check={check}
                      viewLogLabel={labels.detailsLabel}
                      detailsLabel={labels.detailsLabel}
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
