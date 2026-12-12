import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  GitCommitHorizontal,
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
} from '../../icons';
import { PullRequestDiffStat } from './pull-request-diff-stat';
import { formatRelativeTime } from './pull-request-presentation';
import { PullRequestTimelineConversationGroup } from './pull-request-timeline-conversation-group';
import { PullRequestTimelineMarker } from './pull-request-timeline-marker';
import { PullRequestTimelineReviewRow } from './pull-request-timeline-review-row';
import { PullRequestTimelineThreadRow } from './pull-request-timeline-thread-row';
import {
  DEFAULT_TIMELINE_LABELS,
  type PullRequestTimelineLabels,
  type PullRequestTimelineRowItem,
} from './pull-request-timeline-types';

export type { PullRequestTimelineLabels, PullRequestTimelineRowItem };

export interface PullRequestTimelineRowProps {
  readonly item: PullRequestTimelineRowItem;
  readonly scopeKey?: string;
  readonly repoBaseUrl?: string;
  readonly busy?: boolean;
  readonly locale?: string;
  readonly labels?: PullRequestTimelineLabels;
  readonly onOpenCommit?: (sha: string, htmlUrl?: string) => void;
  readonly onToggleResolved?: (nativeRef: string, resolved: boolean) => Promise<boolean> | boolean;
  readonly onUpdateComment?: (commentId: number, body: string) => Promise<boolean> | boolean;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestTimelineRow = memo(function PullRequestTimelineRow({
  item,
  scopeKey = '',
  repoBaseUrl,
  busy = false,
  locale = 'en-US',
  labels = DEFAULT_TIMELINE_LABELS,
  onOpenCommit,
  onToggleResolved,
  onUpdateComment,
  onOpenExternal,
}: PullRequestTimelineRowProps) {
  const handleCommitClick = usePersistCallback(() => {
    if (item.kind !== 'commit') {
      return;
    }
    if (onOpenCommit) {
      onOpenCommit(item.sha, item.htmlUrl);
    } else if (item.htmlUrl) {
      onOpenExternal?.(item.htmlUrl);
    }
  });

  const timeText = formatRelativeTime(item.timestamp, locale);

  if (item.kind === 'comment_group') {
    return (
      <PullRequestTimelineConversationGroup
        openKey={`${scopeKey}:${item.id}`}
        entries={item.entries}
        repoBaseUrl={repoBaseUrl}
        busy={busy}
        locale={locale}
        labels={labels}
        onUpdateComment={onUpdateComment}
        onOpenExternal={onOpenExternal}
      />
    );
  }

  if (item.kind === 'review_thread') {
    return (
      <PullRequestTimelineThreadRow
        openKey={`${scopeKey}:${item.id}:${item.isResolved}`}
        item={item}
        repoBaseUrl={repoBaseUrl}
        busy={busy}
        locale={locale}
        labels={labels}
        onToggleResolved={onToggleResolved}
        onUpdateComment={onUpdateComment}
        onOpenExternal={onOpenExternal}
      />
    );
  }

  if (item.kind === 'review') {
    return (
      <PullRequestTimelineReviewRow
        item={item}
        repoBaseUrl={repoBaseUrl}
        locale={locale}
        openOnHostLabel={labels.openOnHost}
        onOpenExternal={onOpenExternal}
      />
    );
  }

  if (item.kind === 'commit') {
    const firstLine = item.message.split('\n')[0] || labels.untitledCommit;
    return (
      <button
        type="button"
        onClick={handleCommitClick}
        className="group relative block w-full cursor-pointer rounded-sm pb-5 pl-12 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <PullRequestTimelineMarker
          actor={item.author}
          icon={<GitCommitHorizontal aria-hidden className="size-3.5" />}
          className="top-5"
        />
        <div className="flex min-w-0 items-center gap-2.5 py-1.5">
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
              {firstLine}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-3xs text-muted-foreground">
              <code className="font-mono">{item.sha.slice(0, 7)}</code>
              {item.authorLabel ? <span>{item.authorLabel}</span> : null}
              {timeText ? <span>{timeText}</span> : null}
            </div>
          </div>
          {item.additions != null && item.deletions != null ? (
            <PullRequestDiffStat
              additions={item.additions}
              deletions={item.deletions}
              className="ml-auto shrink-0 font-mono text-3xs"
            />
          ) : null}
        </div>
      </button>
    );
  }

  const LifecycleIcon =
    item.kind === 'opened'
      ? GitPullRequestArrow
      : item.kind === 'merged'
        ? GitMerge
        : GitPullRequestClosed;

  return (
    <div className="relative pb-5 pl-12">
      <PullRequestTimelineMarker
        icon={<LifecycleIcon aria-hidden className="size-3.5" />}
        className="top-5"
      />
      <div className="py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {item.actor?.login ? (
            <span className="font-semibold text-foreground">{item.actor.login}</span>
          ) : null}
          <span className="font-semibold text-foreground">{item.label}</span>
        </div>
        {timeText ? <div className="mt-0.5 text-2xs text-muted-foreground">{timeText}</div> : null}
      </div>
    </div>
  );
});
