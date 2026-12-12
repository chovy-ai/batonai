import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, Link2 } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import { PullRequestChecksBadge } from './pull-request-checks-badge';
import { PullRequestDiffStat } from './pull-request-diff-stat';
import { PullRequestLabelChip } from './pull-request-label-chip';
import {
  formatRelativeTime,
  type PullRequestActorView,
  type PullRequestChecksKind,
  type PullRequestLabelView,
  type PullRequestReviewKind,
  type PullRequestStatusKind,
} from './pull-request-presentation';
import { PullRequestReviewBadge } from './pull-request-review-badge';
import { PullRequestStatusIcon } from './pull-request-status-icon';

export interface PullRequestListRowItem {
  readonly id: string;
  readonly host: string;
  readonly owner: string;
  readonly repo: string;
  readonly number: number;
  readonly title: string;
  readonly htmlUrl: string;
  readonly status: PullRequestStatusKind;
  readonly isDraft: boolean;
  readonly hasConflicts: boolean;
  readonly author?: PullRequestActorView;
  readonly headBranch: string;
  readonly additions: number;
  readonly deletions: number;
  readonly checksStatus: PullRequestChecksKind;
  readonly reviewStatus: PullRequestReviewKind;
  readonly labels: readonly PullRequestLabelView[];
  readonly updatedAt: string;
}

export interface PullRequestListRowLabels {
  readonly statusLabel: string;
  readonly checksLabel?: string;
  readonly reviewLabel?: string;
  readonly copyLink: string;
  readonly openExternal: string;
}

export interface PullRequestListRowProps {
  readonly item: PullRequestListRowItem;
  readonly labels: PullRequestListRowLabels;
  readonly selected: boolean;
  readonly showRepo?: boolean;
  readonly locale?: string;
  readonly onSelect: (item: PullRequestListRowItem) => void;
  readonly onCopyLink?: (url: string) => void;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestListRow = memo(function PullRequestListRow({
  item,
  labels,
  selected,
  showRepo = false,
  locale = 'en-US',
  onSelect,
  onCopyLink,
  onOpenExternal,
}: PullRequestListRowProps) {
  const handleSelect = usePersistCallback(() => {
    onSelect(item);
  });

  const handleCopy = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onCopyLink?.(item.htmlUrl);
  });

  const handleOpenExternal = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onOpenExternal?.(item.htmlUrl);
  });

  const visibleLabels = item.labels.slice(0, 2);
  const overflowLabels = Math.max(0, item.labels.length - visibleLabels.length);
  const updatedText = formatRelativeTime(item.updatedAt, locale);

  return (
    <div
      className={cn(
        'group relative flex items-center rounded-md transition-colors',
        selected ? 'bg-accent' : 'hover:bg-accent/60',
      )}
    >
      <button
        type="button"
        aria-current={selected ? 'true' : undefined}
        onClick={handleSelect}
        className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <PullRequestStatusIcon
          status={item.status}
          isDraft={item.isDraft}
          hasConflicts={item.hasConflicts}
          label={labels.statusLabel}
          className="mt-0.5"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
              {`#${item.number}`}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
              {item.title}
            </span>
            <PullRequestChecksBadge status={item.checksStatus} label={labels.checksLabel} />
            <PullRequestReviewBadge status={item.reviewStatus} label={labels.reviewLabel} />
            <PullRequestDiffStat additions={item.additions} deletions={item.deletions} />
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1">
              <PullRequestActorAvatar actor={item.author} className="size-3.5" />
              <span className="max-w-24 truncate">{item.author?.login ?? 'ghost'}</span>
            </span>
            {showRepo ? (
              <span className="truncate font-mono text-2xs">
                {item.owner}/{item.repo}
              </span>
            ) : null}
            {visibleLabels.map((label) => (
              <PullRequestLabelChip key={label.name} label={label} />
            ))}
            {overflowLabels > 0 ? (
              <span className="shrink-0 text-2xs tabular-nums">+{overflowLabels}</span>
            ) : null}
            {updatedText ? (
              <span className="ms-auto shrink-0 text-2xs tabular-nums">{updatedText}</span>
            ) : null}
          </span>
        </span>
      </button>
      {item.htmlUrl && (onCopyLink || onOpenExternal) ? (
        <div className="pointer-events-none absolute end-2 top-1.5 flex items-center gap-0.5 rounded-sm bg-background/90 px-0.5 opacity-0 shadow-xs transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
          {onCopyLink ? (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={labels.copyLink}
              onClick={handleCopy}
            >
              <Link2 className="size-3.5" />
            </Button>
          ) : null}
          {onOpenExternal ? (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={labels.openExternal}
              onClick={handleOpenExternal}
            >
              <ExternalLink className="size-3.5" />
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});
