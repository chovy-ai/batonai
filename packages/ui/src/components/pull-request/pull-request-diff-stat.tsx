import { memo } from 'react';
import { cn } from '../../lib/cn';
import { formatDiffCount } from './pull-request-presentation';

export interface PullRequestDiffStatProps {
  readonly additions: number;
  readonly deletions: number;
  readonly className?: string;
}

export const PullRequestDiffStat = memo(function PullRequestDiffStat({
  additions,
  deletions,
  className,
}: PullRequestDiffStatProps) {
  if (additions === 0 && deletions === 0) {
    return null;
  }
  return (
    <span
      className={cn('inline-flex items-baseline gap-1 font-mono text-2xs tabular-nums', className)}
    >
      <span className="text-diff-addition-foreground">+{formatDiffCount(additions)}</span>
      <span className="text-diff-deletion-foreground">-{formatDiffCount(deletions)}</span>
    </span>
  );
});
