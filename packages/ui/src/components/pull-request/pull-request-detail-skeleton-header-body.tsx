import { memo } from 'react';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { Skeleton } from '../skeleton/skeleton';
import { PullRequestActorLabel } from './pull-request-actor-label';
import { PullRequestCopyableCode } from './pull-request-copyable-code';
import { PullRequestDetailHeaderBody } from './pull-request-detail-header-body';
import type {
  PullRequestDetailGhostSeed,
  PullRequestDetailSkeletonLabels,
} from './pull-request-detail-skeleton-types';
import { PullRequestDiffStat } from './pull-request-diff-stat';
import { formatRelativeTime } from './pull-request-presentation';

export interface PullRequestDetailSkeletonHeaderBodyProps {
  readonly seed: PullRequestDetailGhostSeed | null;
  readonly locale: string;
  readonly labels?: PullRequestDetailSkeletonLabels;
}

export const PullRequestDetailSkeletonHeaderBody = memo(
  function PullRequestDetailSkeletonHeaderBody({
    seed,
    locale,
    labels,
  }: PullRequestDetailSkeletonHeaderBodyProps) {
    const relativeUpdated = seed?.updatedAt ? formatRelativeTime(seed.updatedAt, locale) : '';
    const hasDiff = seed !== null && (seed.additions !== undefined || seed.deletions !== undefined);

    return (
      <PullRequestDetailHeaderBody
        title={
          <div className="flex min-h-7 min-w-0 items-center sm:min-h-6">
            {seed ? (
              <h1 className="truncate text-base font-semibold leading-snug text-foreground">
                {seed.title}
              </h1>
            ) : (
              <Skeleton className="rounded-sm h-5 w-4/5 max-w-md" />
            )}
          </div>
        }
        author={
          seed?.author ? (
            <PullRequestActorLabel actor={seed.author} tooltip={false} />
          ) : (
            <span className="flex items-center gap-1.5">
              <Skeleton className="rounded-full size-4" />
              <Skeleton className="rounded-sm h-3 w-14" />
            </span>
          )
        }
        updated={
          relativeUpdated ? (
            <span>{`${labels?.updatedPrefix ?? 'updated'} ${relativeUpdated}`}</span>
          ) : (
            <Skeleton className="rounded-sm h-3 w-16" />
          )
        }
        checkout={
          seed ? (
            <PullRequestCopyableCode
              value={`gh pr checkout ${seed.number}`}
              copyLabel={labels?.copyCheckout ?? 'Copy checkout command'}
              copiedLabel={labels?.copiedCheckout ?? 'Copied'}
              className="ml-auto font-mono"
              tooltipSide="bottom"
            />
          ) : null
        }
        base={
          <span className="inline-flex max-w-[40%] min-w-0 shrink-0 items-center gap-1">
            {seed?.baseBranch ? (
              <code className="flex min-w-0">
                <MiddleTruncate value={seed.baseBranch} showTitle={false} />
              </code>
            ) : (
              <Skeleton className="rounded-sm h-3 w-12" />
            )}
          </span>
        }
        head={
          seed?.headBranch ? (
            <PullRequestCopyableCode
              value={seed.headBranch}
              copyLabel={labels?.copyBranch ?? 'Copy branch'}
              copiedLabel={labels?.copiedBranch ?? 'Copied'}
              className="min-w-0 font-mono"
            />
          ) : (
            <Skeleton className="rounded-sm h-3 w-32 flex-1" />
          )
        }
        files={
          seed?.changedFiles !== undefined ? (
            `${seed.changedFiles.toLocaleString()} files`
          ) : (
            <Skeleton className="rounded-sm h-3 w-10" />
          )
        }
        diffStat={
          hasDiff ? (
            <PullRequestDiffStat
              additions={seed.additions ?? 0}
              deletions={seed.deletions ?? 0}
              className="shrink-0 font-mono text-xs"
            />
          ) : (
            <Skeleton className="rounded-sm h-3 w-20" />
          )
        }
      />
    );
  },
);
