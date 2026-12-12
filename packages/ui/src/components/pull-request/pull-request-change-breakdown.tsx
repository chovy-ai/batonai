import { memo } from 'react';
import type { PullRequestChangeBreakdown } from '../code-review/changed-file-kind';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup } from '../tooltip/tooltip-popup';
import { TooltipTrigger } from '../tooltip/tooltip-trigger';
import { PullRequestDiffStat } from './pull-request-diff-stat';
import { formatDiffCount } from './pull-request-presentation';

export interface PullRequestChangeBreakdownLabels {
  readonly code: string;
  readonly tests: string;
  readonly docs: string;
  readonly generated: string;
}

export interface PullRequestChangeBreakdownProps {
  readonly additions: number;
  readonly deletions: number;
  readonly breakdown?: PullRequestChangeBreakdown;
  readonly labels: PullRequestChangeBreakdownLabels;
  readonly className?: string;
}

export const PullRequestChangeBreakdownStat = memo(function PullRequestChangeBreakdownStat({
  additions,
  deletions,
  breakdown,
  labels,
  className,
}: PullRequestChangeBreakdownProps) {
  if (additions === 0 && deletions === 0) {
    return null;
  }

  const rows = breakdown
    ? (
        [
          { key: 'code', label: labels.code, stat: breakdown.code },
          { key: 'tests', label: labels.tests, stat: breakdown.tests },
          { key: 'docs', label: labels.docs, stat: breakdown.docs },
          { key: 'generated', label: labels.generated, stat: breakdown.generated },
        ] as const
      ).filter((row) => row.stat.additions > 0 || row.stat.deletions > 0)
    : [];

  if (rows.length === 0) {
    return (
      <PullRequestDiffStat additions={additions} deletions={deletions} className={className} />
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex cursor-default">
            <PullRequestDiffStat
              additions={additions}
              deletions={deletions}
              className={className}
            />
          </span>
        }
      />
      <TooltipPopup side="bottom">
        <div className="grid grid-cols-[auto_auto_auto] gap-x-3 gap-y-1 font-mono text-2xs tabular-nums">
          {rows.map((row) => (
            <div key={row.key} className="col-span-3 grid grid-cols-subgrid items-center">
              <span className="font-sans text-muted-foreground">{row.label}</span>
              <span className="text-right text-diff-addition-foreground">
                +{formatDiffCount(row.stat.additions)}
              </span>
              <span className="text-right text-diff-deletion-foreground">
                -{formatDiffCount(row.stat.deletions)}
              </span>
            </div>
          ))}
        </div>
      </TooltipPopup>
    </Tooltip>
  );
});
