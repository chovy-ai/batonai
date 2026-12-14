import { memo } from 'react';
import { Search } from '../../icons';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import { PullRequestListRowLabels as RowLabels } from './pull-request-list-row-labels';
import type { PullRequestListRowItem } from './pull-request-list-row-types';
import { formatRelativeTime } from './pull-request-presentation';

export interface PullRequestListRowMetaProps {
  readonly item: PullRequestListRowItem;
  readonly showRepo: boolean;
  readonly locale: string;
  readonly matchedElsewhereLabel?: string;
}

export const PullRequestListRowMeta = memo(function PullRequestListRowMeta({
  item,
  showRepo,
  locale,
  matchedElsewhereLabel,
}: PullRequestListRowMetaProps) {
  const updatedText = formatRelativeTime(item.updatedAt, locale);
  const authorLogin = item.author?.login ?? 'ghost';

  return (
    <span className="@container/pr-row-meta flex min-w-0 items-center gap-1.5 overflow-hidden text-2xs text-muted-foreground">
      {item.matchedElsewhere && matchedElsewhereLabel ? (
        <SharedTooltipTrigger label={matchedElsewhereLabel}>
          <span className="flex min-w-6 items-center gap-1 overflow-hidden rounded-full border border-border/60 px-1 text-3xs">
            <span className="sr-only">{matchedElsewhereLabel}</span>
            <Search aria-hidden className="size-3 shrink-0" />
            <span aria-hidden className="hidden truncate @xs/pr-row-meta:block">
              {matchedElsewhereLabel}
            </span>
          </span>
        </SharedTooltipTrigger>
      ) : null}
      <SharedTooltipTrigger label={authorLogin}>
        <span className="inline-flex min-w-3.5 max-w-40 items-center gap-1">
          <PullRequestActorAvatar actor={item.author} className="size-3.5" />
          <span className="sr-only @xs/pr-row-meta:not-sr-only @xs/pr-row-meta:truncate">
            {authorLogin}
          </span>
        </span>
      </SharedTooltipTrigger>
      {showRepo ? (
        <span className="truncate">
          {item.owner}/{item.repo}
        </span>
      ) : null}
      <RowLabels labels={item.labels} />
      {updatedText ? (
        <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums">{updatedText}</span>
      ) : null}
    </span>
  );
});
