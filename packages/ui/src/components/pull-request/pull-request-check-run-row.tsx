import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, Terminal } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestChecksBadge } from './pull-request-checks-badge';
import type { PullRequestChecksKind } from './pull-request-presentation';

export interface PullRequestCheckRunView {
  readonly id: string;
  readonly name: string;
  readonly status: PullRequestChecksKind;
  readonly statusText: string;
  readonly detailsUrl?: string;
  readonly jobId?: number;
}

export interface PullRequestCheckRunRowProps {
  readonly check: PullRequestCheckRunView;
  readonly viewLogLabel: string;
  readonly detailsLabel: string;
  readonly onViewLog?: (jobId: number, checkName: string) => void;
  readonly onOpenDetails?: (url: string) => void;
}

export const PullRequestCheckRunRow = memo(function PullRequestCheckRunRow({
  check,
  viewLogLabel,
  detailsLabel,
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

  return (
    <div className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs hover:bg-accent/50">
      <PullRequestChecksBadge status={check.status} />
      <SharedTooltipTrigger label={check.name}>
        <span className="min-w-0 flex-1 truncate text-foreground">{check.name}</span>
      </SharedTooltipTrigger>
      <span className="shrink-0 text-2xs text-muted-foreground">{check.statusText}</span>
      {check.jobId && check.jobId > 0 && onViewLog ? (
        <Button size="xs" variant="ghost" onClick={handleViewLog}>
          <Terminal aria-hidden className="size-3" />
          <span>{viewLogLabel}</span>
        </Button>
      ) : null}
      {check.detailsUrl && onOpenDetails ? (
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
