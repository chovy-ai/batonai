import { memo } from 'react';
import { cn } from '../../lib/cn';
import { PullRequestCheckRunRow, type PullRequestCheckRunView } from './pull-request-check-run-row';

export interface PullRequestChecksListProps {
  readonly checks: readonly PullRequestCheckRunView[];
  readonly viewLogLabel: string;
  readonly detailsLabel: string;
  readonly onViewLog?: (jobId: number, checkName: string) => void;
  readonly onOpenDetails?: (url: string) => void;
}

export const PullRequestChecksList = memo(function PullRequestChecksList({
  checks,
  viewLogLabel,
  detailsLabel,
  onViewLog,
  onOpenDetails,
}: PullRequestChecksListProps) {
  const hasActions = checks.some(
    (check) =>
      Boolean(check.jobId && check.jobId > 0 && onViewLog) ||
      Boolean(check.detailsUrl && onOpenDetails),
  );

  return (
    <ul
      className={cn(
        'grid gap-x-2 gap-y-1.5 pe-3',
        hasActions
          ? 'grid-cols-[auto_minmax(0,1fr)_auto_auto]'
          : 'grid-cols-[auto_minmax(0,1fr)_auto]',
      )}
    >
      {checks.map((check) => (
        <PullRequestCheckRunRow
          key={check.id}
          check={check}
          variant="subgrid"
          showActionColumn={hasActions}
          viewLogLabel={viewLogLabel}
          detailsLabel={detailsLabel}
          onViewLog={onViewLog}
          onOpenDetails={onOpenDetails}
        />
      ))}
    </ul>
  );
});
