import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleSlash,
  CircleX,
  OctagonX,
  Terminal,
} from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import type { PullRequestCheckRunView, PullRequestCheckStatus } from './pull-request-check-run-row';

export interface PullRequestSummaryChecksProps {
  readonly checks: readonly PullRequestCheckRunView[];
  readonly emptyLabel: string;
  readonly viewLogLabel: string;
  readonly onViewLog?: (jobId: number, checkName: string) => void;
  readonly onOpenDetails?: (url: string) => void;
}

function renderCheckIcon(status: PullRequestCheckStatus) {
  switch (status) {
    case 'passed':
      return <CircleCheck aria-hidden className="size-3.5 shrink-0 text-success-foreground" />;
    case 'failed':
      return <CircleX aria-hidden className="size-3.5 shrink-0 text-destructive" />;
    case 'cancelled':
      return <OctagonX aria-hidden className="size-3.5 shrink-0 text-muted-foreground/70" />;
    case 'running':
    case 'pending':
      return <Spinner aria-hidden className="size-3.5 shrink-0 text-warning-foreground" />;
    case 'action-required':
      return <CircleDot aria-hidden className="size-3.5 shrink-0 text-warning-foreground" />;
    case 'skipped':
      return <CircleSlash aria-hidden className="size-3.5 shrink-0 text-muted-foreground/70" />;
    default:
      return <CircleDashed aria-hidden className="size-3.5 shrink-0 text-muted-foreground/70" />;
  }
}

export const PullRequestSummaryChecks = memo(function PullRequestSummaryChecks({
  checks,
  emptyLabel,
  viewLogLabel,
  onViewLog,
  onOpenDetails,
}: PullRequestSummaryChecksProps) {
  const handleRowClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const url = event.currentTarget.dataset.url;
    if (url) {
      onOpenDetails?.(url);
    }
  });

  const handleLogClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const rawId = event.currentTarget.dataset.jobId;
    const name = event.currentTarget.dataset.checkName ?? '';
    const jobId = rawId ? Number(rawId) : 0;
    if (jobId > 0) {
      onViewLog?.(jobId, name);
    }
  });

  if (checks.length === 0) {
    return <p className="text-xs text-muted-foreground">{emptyLabel}</p>;
  }

  const anyHasLog = Boolean(onViewLog && checks.some((check) => check.jobId && check.jobId > 0));

  return (
    <div>
      {checks.map((check) => {
        const clickable = Boolean(check.detailsUrl && onOpenDetails);
        const hasLog = Boolean(check.jobId && check.jobId > 0 && onViewLog);
        return (
          <div
            key={check.id}
            className="group flex items-center gap-2 rounded-md pr-1 hover:bg-accent/60"
          >
            <button
              type="button"
              disabled={!clickable}
              data-url={check.detailsUrl ?? ''}
              onClick={handleRowClick}
              className={cn(
                'flex min-w-0 flex-1 items-start gap-2 rounded-md px-2 py-2 text-left text-xs leading-5 [&>svg]:mt-0.5',
                clickable ? 'cursor-pointer' : 'cursor-default',
              )}
            >
              {renderCheckIcon(check.status)}
              <span className="min-w-0 flex-1 wrap-anywhere text-foreground">{check.name}</span>
              <span className="shrink-0 text-muted-foreground">{check.statusText}</span>
            </button>
            {hasLog ? (
              <SharedTooltipTrigger label={viewLogLabel}>
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  aria-label={viewLogLabel}
                  data-job-id={check.jobId}
                  data-check-name={check.name}
                  onClick={handleLogClick}
                >
                  <Terminal aria-hidden className="size-3" />
                </Button>
              </SharedTooltipTrigger>
            ) : anyHasLog ? (
              <span aria-hidden className="size-6 shrink-0" />
            ) : null}
          </div>
        );
      })}
    </div>
  );
});
