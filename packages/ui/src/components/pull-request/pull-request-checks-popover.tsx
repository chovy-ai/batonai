import { type MouseEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { CircleCheck, CircleDot, CircleX, RotateCcw } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { ScrollArea } from '../scroll-area/scroll-area';
import type { PullRequestCheckRunView } from './pull-request-check-run-row';
import { PullRequestChecksList } from './pull-request-checks-list';
import { PullRequestChecksStatusLine } from './pull-request-checks-status-line';
import type { PullRequestChecksKind } from './pull-request-presentation';

export interface PullRequestChecksPopoverLabels {
  readonly heading: string;
  readonly summaryText: string;
  readonly emptyText: string;
  readonly rerunFailed: string;
  readonly rerunAll: string;
  readonly viewLog: string;
  readonly details: string;
  readonly showAll?: string;
  readonly showLess?: string;
  readonly openAriaLabel?: string;
}

export interface PullRequestChecksPopoverProps {
  readonly status: PullRequestChecksKind;
  readonly checks: readonly PullRequestCheckRunView[];
  readonly hasFailed: boolean;
  readonly busy?: boolean;
  readonly align?: 'start' | 'end';
  readonly defaultOpen?: boolean;
  readonly defaultShowAll?: boolean;
  readonly labels: PullRequestChecksPopoverLabels;
  readonly onRerunFailed?: () => void;
  readonly onRerunAll?: () => void;
  readonly onViewLog?: (jobId: number, checkName: string) => void;
  readonly onOpenDetails?: (url: string) => void;
}

function renderSummaryIcon(status: PullRequestChecksKind) {
  switch (status) {
    case 'passed':
      return <CircleCheck aria-hidden className="size-3.5 shrink-0 text-success-foreground" />;
    case 'failed':
    case 'cancelled':
      return <CircleX aria-hidden className="size-3.5 shrink-0 text-destructive" />;
    case 'running':
    case 'pending':
      return <CircleDot aria-hidden className="size-3.5 shrink-0 text-warning-foreground" />;
    default:
      return <CircleDot aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />;
  }
}

export const PullRequestChecksPopover = memo(function PullRequestChecksPopover({
  status,
  checks,
  hasFailed,
  busy = false,
  align = 'end',
  defaultOpen = false,
  defaultShowAll = false,
  labels,
  onRerunFailed,
  onRerunAll,
  onViewLog,
  onOpenDetails,
}: PullRequestChecksPopoverProps) {
  const [showAll, setShowAll] = useState(defaultShowAll);

  const { visibleChecks, canCollapse } = useMemo(() => {
    const attention: PullRequestCheckRunView[] = [];
    const running: PullRequestCheckRunView[] = [];
    const completed: PullRequestCheckRunView[] = [];
    for (const check of checks) {
      if (
        check.status === 'failed' ||
        check.status === 'cancelled' ||
        check.status === 'action-required'
      ) {
        attention.push(check);
      } else if (check.status === 'running' || check.status === 'pending') {
        running.push(check);
      } else {
        completed.push(check);
      }
    }
    const collapsible = attention.length + running.length > 0 && completed.length > 0;
    const list = [...attention, ...running, ...(showAll || !collapsible ? completed : [])];
    return { visibleChecks: list, canCollapse: collapsible };
  }, [checks, showAll]);

  const handleToggleShowAll = usePersistCallback(() => {
    setShowAll((prev) => !prev);
  });

  const handleStopPropagation = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    event.stopPropagation();
  });

  const triggerIcon = (
    <PopoverTrigger
      aria-label={labels.openAriaLabel ?? `${labels.heading}: ${labels.summaryText}`}
      onClick={handleStopPropagation}
      render={
        <button
          type="button"
          className={cn(
            'inline-flex shrink-0 cursor-pointer items-center gap-x-1.5 rounded-sm text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          )}
        />
      }
    >
      {renderSummaryIcon(status)}
      <span className="whitespace-nowrap">{labels.summaryText}</span>
    </PopoverTrigger>
  );

  return (
    <Popover defaultOpen={defaultOpen}>
      <PullRequestChecksStatusLine
        className="text-muted-foreground"
        icon={triggerIcon}
        label={null}
      />
      <PopoverPopup
        align={align}
        width="md"
        side="bottom"
        aria-label={labels.heading}
        onClick={handleStopPropagation}
      >
        <p className="mb-1 text-sm font-medium text-foreground">{labels.heading}</p>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-xs text-muted-foreground">{labels.summaryText}</p>
          {checks.length > 0 && (onRerunFailed || onRerunAll) ? (
            <div className="flex shrink-0 items-center gap-1">
              {hasFailed && onRerunFailed ? (
                <Button size="micro" variant="outline" disabled={busy} onClick={onRerunFailed}>
                  <RotateCcw aria-hidden className="size-3" />
                  <span>{labels.rerunFailed}</span>
                </Button>
              ) : null}
              {onRerunAll ? (
                <Button size="micro" variant="ghost-muted" disabled={busy} onClick={onRerunAll}>
                  <span>{labels.rerunAll}</span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        {checks.length === 0 ? (
          <p className="text-xs text-muted-foreground">{labels.emptyText}</p>
        ) : (
          <>
            <ScrollArea className="-me-3 max-h-64 w-auto">
              <PullRequestChecksList
                checks={visibleChecks}
                viewLogLabel={labels.viewLog}
                detailsLabel={labels.details}
                onViewLog={onViewLog}
                onOpenDetails={onOpenDetails}
              />
            </ScrollArea>
            {canCollapse ? (
              <div className="mt-1.5 -ml-2">
                <Button
                  variant="ghost"
                  size="xs"
                  aria-expanded={showAll}
                  onClick={handleToggleShowAll}
                >
                  {showAll ? (labels.showLess ?? 'Show less') : (labels.showAll ?? 'Show all')}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </PopoverPopup>
    </Popover>
  );
});
