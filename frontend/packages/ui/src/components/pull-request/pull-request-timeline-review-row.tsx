import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { CircleCheck, CircleDashed, CircleX, ExternalLink } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { visiblePullRequestBody } from '../markdown/markdown-pr-extensions';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestMarkdown } from './pull-request-markdown';
import { formatRelativeTime } from './pull-request-presentation';
import {
  type PullRequestReviewOutcome,
  pullRequestReviewOutcomeToneClassName,
} from './pull-request-review-outcome';
import { PullRequestTimelineMarker } from './pull-request-timeline-marker';
import type { PullRequestTimelineRowItem } from './pull-request-timeline-types';

type TimelineReviewItem = Extract<PullRequestTimelineRowItem, { readonly kind: 'review' }>;

export interface PullRequestTimelineReviewRowProps {
  readonly item: TimelineReviewItem;
  readonly repoBaseUrl?: string;
  readonly locale?: string;
  readonly openOnHostLabel: string;
  readonly onOpenExternal?: (url: string) => void;
}

function renderVerdictFallbackIcon(outcome: PullRequestReviewOutcome) {
  if (outcome === 'approved') {
    return <CircleCheck aria-hidden className="size-3.5 text-success-foreground" />;
  }
  if (outcome === 'changes-requested') {
    return <CircleX aria-hidden className="size-3.5 text-destructive" />;
  }
  return <CircleDashed aria-hidden className="size-3.5 text-muted-foreground/70" />;
}

export const PullRequestTimelineReviewRow = memo(function PullRequestTimelineReviewRow({
  item,
  repoBaseUrl,
  locale = 'en-US',
  openOnHostLabel,
  onOpenExternal,
}: PullRequestTimelineReviewRowProps) {
  const handleOpen = usePersistCallback(() => {
    if (item.htmlUrl) {
      onOpenExternal?.(item.htmlUrl);
    }
  });

  const timeText = formatRelativeTime(item.timestamp, locale);
  const visible = visiblePullRequestBody(item.body);
  const verdictSpan = (
    <span
      className={cn(
        'font-medium lowercase',
        item.stale
          ? 'text-muted-foreground opacity-70'
          : pullRequestReviewOutcomeToneClassName(item.outcome),
      )}
    >
      {item.verdictLabel}
    </span>
  );

  return (
    <div className="group relative pb-5 pl-12">
      <PullRequestTimelineMarker
        actor={item.actor}
        icon={renderVerdictFallbackIcon(item.outcome)}
        className="top-6"
      />
      <div className="flex min-w-0 flex-wrap items-center gap-2 py-1.5">
        <div className="min-w-0 flex-1">
          <h2 className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
            <span className="font-semibold text-foreground">{item.actor?.login ?? 'ghost'}</span>
            {item.stale && item.staleLabel ? (
              <SharedTooltipTrigger label={item.staleLabel}>{verdictSpan}</SharedTooltipTrigger>
            ) : (
              verdictSpan
            )}
          </h2>
          {timeText ? (
            <div className="mt-0.5 text-2xs text-muted-foreground">{timeText}</div>
          ) : null}
        </div>
        {item.htmlUrl && onOpenExternal ? (
          <Button
            size="icon-xs"
            variant="ghost-muted"
            className="-mr-1 shrink-0"
            aria-label={openOnHostLabel}
            onClick={handleOpen}
          >
            <ExternalLink aria-hidden className="size-3" />
          </Button>
        ) : null}
      </div>
      {visible ? (
        <div className="mt-2">
          <PullRequestMarkdown text={visible} repoBaseUrl={repoBaseUrl} />
        </div>
      ) : null}
    </div>
  );
});
