import { memo } from 'react';
import { cn } from '../../lib/cn';
import type { PullRequestChangeBreakdown } from '../code-review/changed-file-kind';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup } from '../tooltip/tooltip-popup';
import { TooltipTrigger } from '../tooltip/tooltip-trigger';
import { PullRequestDiffStat } from './pull-request-diff-stat';
import { formatDiffCount } from './pull-request-presentation';

export interface PullRequestChangeBreakdownLabels {
  readonly code: string;
  readonly tests: string;
  readonly mocks?: string;
  readonly generated: string;
  readonly docs: string;
  readonly total?: string;
}

export interface PullRequestChangeBreakdownProps {
  readonly additions: number;
  readonly deletions: number;
  readonly breakdown?: PullRequestChangeBreakdown;
  readonly labels: PullRequestChangeBreakdownLabels;
  readonly defaultOpen?: boolean;
  readonly className?: string;
}

interface BreakdownEntry {
  readonly key: string;
  readonly label: string;
  readonly additions: number;
  readonly deletions: number;
}

const BreakdownRow = memo(function BreakdownRow({
  label,
  additions,
  deletions,
}: Omit<BreakdownEntry, 'key'>) {
  return (
    <>
      <span className="font-sans">
        {label} <span className="sr-only">{`${additions} additions, ${deletions} deletions`}</span>
      </span>
      <span aria-hidden="true" className="text-right text-diff-addition-foreground">
        +{formatDiffCount(additions)}
      </span>
      <span aria-hidden="true" className="text-right text-diff-deletion-foreground">
        -{formatDiffCount(deletions)}
      </span>
    </>
  );
});

export const PullRequestChangeBreakdownStat = memo(function PullRequestChangeBreakdownStat({
  additions,
  deletions,
  breakdown,
  labels,
  defaultOpen = false,
  className,
}: PullRequestChangeBreakdownProps) {
  if (additions === 0 && deletions === 0) {
    return null;
  }

  const rows: BreakdownEntry[] = breakdown
    ? (
        [
          { key: 'code', label: labels.code, ...breakdown.code },
          { key: 'tests', label: labels.tests, ...breakdown.tests },
          { key: 'mocks', label: labels.mocks ?? 'Mocks', ...breakdown.mocks },
          { key: 'generated', label: labels.generated, ...breakdown.generated },
          { key: 'docs', label: labels.docs, ...breakdown.docs },
        ] as const
      ).filter((row) => row.additions > 0 || row.deletions > 0)
    : [];

  const diffStatNode = (
    <PullRequestDiffStat
      additions={additions}
      deletions={deletions}
      ariaLabel={`${additions} additions, ${deletions} deletions`}
      className={cn('text-xs', className)}
    />
  );

  if (rows.length === 0) {
    return diffStatNode;
  }

  return (
    <Tooltip defaultOpen={defaultOpen}>
      <TooltipTrigger render={<span className="inline-flex cursor-default">{diffStatNode}</span>} />
      <TooltipPopup side="bottom">
        <div className="grid grid-cols-[auto_auto_auto] justify-start gap-x-4 gap-y-1 py-0.5 font-mono text-xs tabular-nums">
          {rows.map((row) => (
            <BreakdownRow
              key={row.key}
              label={row.label}
              additions={row.additions}
              deletions={row.deletions}
            />
          ))}
          <div className="col-span-3 border-t border-border" />
          <BreakdownRow
            label={labels.total ?? 'Total'}
            additions={additions}
            deletions={deletions}
          />
        </div>
      </TooltipPopup>
    </Tooltip>
  );
});
