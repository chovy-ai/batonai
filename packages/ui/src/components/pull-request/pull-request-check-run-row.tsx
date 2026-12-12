import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleSlash,
  CircleX,
  ExternalLink,
  OctagonX,
  Terminal,
} from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import type { PullRequestChecksKind } from './pull-request-presentation';

export type PullRequestCheckStatus =
  | PullRequestChecksKind
  | 'action-required'
  | 'skipped'
  | 'neutral';

export interface PullRequestCheckRunView {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly status: PullRequestCheckStatus;
  readonly statusText: string;
  readonly detailsUrl?: string;
  readonly jobId?: number;
}

export interface PullRequestCheckRunRowProps {
  readonly check: PullRequestCheckRunView;
  readonly viewLogLabel: string;
  readonly detailsLabel: string;
  readonly variant?: 'default' | 'subgrid';
  readonly showActionColumn?: boolean;
  readonly onViewLog?: (jobId: number, checkName: string) => void;
  readonly onOpenDetails?: (url: string) => void;
}

function renderCheckGlyph(status: PullRequestCheckStatus) {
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

export const PullRequestCheckRunRow = memo(function PullRequestCheckRunRow({
  check,
  viewLogLabel,
  detailsLabel,
  variant = 'default',
  showActionColumn = false,
  onViewLog,
  onOpenDetails,
}: PullRequestCheckRunRowProps) {
  const handleViewLog = usePersistCallback(() => {
    if (check.jobId && check.jobId > 0) {
      onViewLog?.(check.jobId, check.name);
    }
  });

  const handleOpenDetails = usePersistCallback(() => {
    if (check.detailsUrl) {
      onOpenDetails?.(check.detailsUrl);
    }
  });

  const hasLog = Boolean(check.jobId && check.jobId > 0 && onViewLog);
  const hasDetails = Boolean(check.detailsUrl && onOpenDetails);

  if (variant === 'subgrid') {
    return (
      <li className="col-span-full grid grid-cols-subgrid items-center text-xs">
        {renderCheckGlyph(check.status)}
        <SharedTooltipTrigger label={check.description ?? check.name}>
          <span className="min-w-0 truncate text-foreground">{check.name}</span>
        </SharedTooltipTrigger>
        <span className="justify-self-end whitespace-nowrap text-muted-foreground">
          {check.statusText}
        </span>
        {showActionColumn ? (
          <span className="inline-flex items-center justify-end gap-1.5">
            {hasLog ? (
              <SharedTooltipTrigger label={viewLogLabel}>
                <Button
                  size="icon-tiny"
                  variant="ghost-muted"
                  aria-label={viewLogLabel}
                  onClick={handleViewLog}
                >
                  <Terminal aria-hidden className="size-3" />
                </Button>
              </SharedTooltipTrigger>
            ) : null}
            {hasDetails ? (
              <button
                type="button"
                className="cursor-pointer whitespace-nowrap text-primary hover:underline"
                onClick={handleOpenDetails}
              >
                {detailsLabel}
              </button>
            ) : null}
          </span>
        ) : null}
      </li>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs hover:bg-accent/50">
      {renderCheckGlyph(check.status)}
      <SharedTooltipTrigger label={check.description ?? check.name}>
        <span className="min-w-0 flex-1 truncate text-foreground">{check.name}</span>
      </SharedTooltipTrigger>
      <span className="shrink-0 text-2xs text-muted-foreground">{check.statusText}</span>
      {hasLog ? (
        <Button size="xs" variant="ghost" onClick={handleViewLog}>
          <Terminal aria-hidden className="size-3" />
          <span>{viewLogLabel}</span>
        </Button>
      ) : null}
      {hasDetails ? (
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={detailsLabel}
          onClick={handleOpenDetails}
        >
          <ExternalLink aria-hidden className="size-3" />
        </Button>
      ) : null}
    </div>
  );
});
