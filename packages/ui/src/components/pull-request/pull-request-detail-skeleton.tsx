import { memo } from 'react';
import { CircleDot, CircleX, MoreHorizontal } from '../../icons';
import { Button } from '../button/button';
import { Skeleton } from '../skeleton/skeleton';
import { PullRequestChecksStatusLine } from './pull-request-checks-status-line';
import { PullRequestDetailCrumbs } from './pull-request-detail-crumbs';
import { PullRequestDetailHeaderFrame } from './pull-request-detail-header-frame';
import { PullRequestDetailSkeletonHeaderBody } from './pull-request-detail-skeleton-header-body';
import { PullRequestDetailSkeletonSummary } from './pull-request-detail-skeleton-summary';
import type {
  PullRequestDetailGhostSeed,
  PullRequestDetailSkeletonLabels,
  PullRequestDetailSkeletonProps,
} from './pull-request-detail-skeleton-types';
import {
  PullRequestDetailTabBar,
  type PullRequestDetailTabItem,
} from './pull-request-detail-tab-bar';

export type {
  PullRequestDetailGhostSeed,
  PullRequestDetailSkeletonLabels,
  PullRequestDetailSkeletonProps,
};

const DEFAULT_TABS: readonly PullRequestDetailTabItem[] = [
  { id: 'summary', label: 'Summary' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'code', label: 'Code' },
];

function renderGhostChecksLine(
  seed: PullRequestDetailGhostSeed | null,
  labels?: PullRequestDetailSkeletonLabels,
) {
  if (seed?.checksStatus === 'failed' || seed?.checksStatus === 'cancelled') {
    return (
      <PullRequestChecksStatusLine
        className="text-destructive"
        icon={<CircleX aria-hidden className="size-3.5" />}
        label={labels?.checksFailing ?? 'Some checks were not successful'}
      />
    );
  }
  if (seed?.checksStatus === 'pending' || seed?.checksStatus === 'running') {
    return (
      <PullRequestChecksStatusLine
        className="text-warning-foreground"
        icon={<CircleDot aria-hidden className="size-3.5" />}
        label={labels?.checksPending ?? 'Some checks are still running'}
      />
    );
  }
  return (
    <PullRequestChecksStatusLine
      icon={<Skeleton className="rounded-full my-px size-3.5" />}
      label={<Skeleton className="rounded-sm h-3 w-28" />}
    />
  );
}

export const PullRequestDetailSkeleton = memo(function PullRequestDetailSkeleton({
  label,
  seed = null,
  number,
  locale = 'en-US',
  tabs = DEFAULT_TABS,
  activeTab = 'summary',
  labels,
  onBack,
  onOpenUrl,
}: PullRequestDetailSkeletonProps) {
  const loadingLabel = labels?.loading ?? label ?? 'Loading pull request…';

  return (
    <output
      aria-busy="true"
      aria-label={loadingLabel}
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background"
    >
      <PullRequestDetailHeaderFrame
        crumbs={
          seed ? (
            <PullRequestDetailCrumbs
              repository={seed.repository}
              number={seed.number}
              title={seed.title}
              status={seed.status}
              isDraft={seed.isDraft}
              pullRequestUrl={seed.htmlUrl}
              onBack={onBack}
              onOpenUrl={onOpenUrl}
            />
          ) : (
            <div className="grid h-7 min-w-0 items-center overflow-hidden pl-4">
              <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                <Skeleton className="rounded-sm h-3.5 w-24" />
                <span className="shrink-0">{`#${number ?? '…'}`}</span>
              </div>
            </div>
          )
        }
        actions={
          <>
            <Skeleton className="rounded-md h-6 w-16" />
            <Button size="icon-xs" variant="ghost-muted" disabled aria-label={loadingLabel}>
              <MoreHorizontal aria-hidden className="size-4" />
            </Button>
          </>
        }
        body={<PullRequestDetailSkeletonHeaderBody seed={seed} locale={locale} labels={labels} />}
        tabBar={
          <PullRequestDetailTabBar tabs={tabs} value={activeTab} inert>
            {renderGhostChecksLine(seed, labels)}
          </PullRequestDetailTabBar>
        }
      />

      <PullRequestDetailSkeletonSummary
        labels={seed?.labels}
        reviewersHeading={labels?.reviewersHeading ?? 'Reviewers'}
        labelsHeading={labels?.labelsHeading ?? 'Labels'}
        noLabels={labels?.noLabels ?? 'None'}
        descriptionHeading={labels?.descriptionHeading ?? 'Description'}
      />
    </output>
  );
});
