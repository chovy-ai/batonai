import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
  MessageSquare,
} from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import { PullRequestCopyableCode } from './pull-request-copyable-code';
import { PullRequestMarkdown } from './pull-request-markdown';
import { formatRelativeTime, type PullRequestTimelineRowItem } from './pull-request-presentation';

export type { PullRequestTimelineRowItem };

export interface PullRequestTimelineRowProps {
  readonly item: PullRequestTimelineRowItem;
  readonly locale?: string;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly openExternalLabel: string;
  readonly onOpenExternal?: (url: string) => void;
}

function resolveReviewBadgeVariant(state: string): 'success' | 'error' | 'secondary' {
  const upper = state.toUpperCase();
  if (upper === 'APPROVED') {
    return 'success';
  }
  if (upper === 'CHANGES_REQUESTED') {
    return 'error';
  }
  return 'secondary';
}

export const PullRequestTimelineRow = memo(function PullRequestTimelineRow({
  item,
  locale = 'en-US',
  copyLabel,
  copiedLabel,
  openExternalLabel,
  onOpenExternal,
}: PullRequestTimelineRowProps) {
  const [expanded, setExpanded] = useState(
    item.kind === 'comment_group' && item.comments.length === 1,
  );
  const handleToggle = usePersistCallback(() => setExpanded((prev) => !prev));
  const handleOpenCommit = usePersistCallback(() => {
    if (item.kind === 'commit' && item.htmlUrl) {
      onOpenExternal?.(item.htmlUrl);
    }
  });
  const timeText = formatRelativeTime(item.timestamp, locale);

  if (item.kind === 'opened') {
    return (
      <div className="flex items-center gap-2.5 py-2 text-xs text-muted-foreground">
        <GitPullRequestArrow aria-hidden className="size-4 shrink-0 text-success-foreground" />
        <PullRequestActorAvatar actor={item.actor} className="size-4" />
        <span className="font-medium text-foreground">{item.actor.login}</span>
        <span>{item.label}</span>
        <span className="ms-auto shrink-0 tabular-nums">{timeText}</span>
      </div>
    );
  }

  if (item.kind === 'merged' || item.kind === 'closed') {
    const StateIcon = item.kind === 'merged' ? GitMerge : GitPullRequestClosed;
    const tone = item.kind === 'merged' ? 'text-pr-merged' : 'text-destructive';
    return (
      <div className="flex items-center gap-2.5 py-2 text-xs text-muted-foreground">
        <StateIcon aria-hidden className={`size-4 shrink-0 ${tone}`} />
        <span className="font-medium text-foreground">{item.label}</span>
        <span className="ms-auto shrink-0 tabular-nums">{timeText}</span>
      </div>
    );
  }

  if (item.kind === 'commit') {
    const firstLine = item.message.split('\n')[0] ?? item.message;
    return (
      <div className="flex items-center gap-2 py-1.5 text-xs">
        <GitCommitHorizontal aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-foreground">{firstLine}</span>
        <span className="shrink-0 text-muted-foreground">{item.authorLabel}</span>
        <PullRequestCopyableCode
          value={item.sha.slice(0, 7)}
          copyLabel={copyLabel}
          copiedLabel={copiedLabel}
        />
        {item.htmlUrl && onOpenExternal ? (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={openExternalLabel}
            onClick={handleOpenCommit}
          >
            <ExternalLink aria-hidden className="size-3" />
          </Button>
        ) : null}
        <span className="shrink-0 text-muted-foreground tabular-nums">{timeText}</span>
      </div>
    );
  }

  if (item.kind === 'review') {
    return (
      <div className="my-1 flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-2 text-xs">
          <PullRequestActorAvatar actor={item.actor} />
          <span className="font-medium text-foreground">{item.actor?.login ?? 'ghost'}</span>
          <Badge size="sm" variant={resolveReviewBadgeVariant(item.state)}>
            {item.verdictLabel}
          </Badge>
          <span className="ms-auto shrink-0 text-muted-foreground tabular-nums">{timeText}</span>
        </div>
        {item.body.trim() ? <PullRequestMarkdown text={item.body} /> : null}
      </div>
    );
  }

  const ToggleIcon = expanded ? ChevronDown : ChevronRight;
  return (
    <div className="my-1 flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <button
        type="button"
        onClick={handleToggle}
        className="flex w-full cursor-pointer items-center gap-2 text-left text-xs text-muted-foreground hover:text-foreground"
      >
        <ToggleIcon aria-hidden className="size-3.5 shrink-0" />
        <MessageSquare aria-hidden className="size-3.5 shrink-0" />
        <span className="font-medium text-foreground">{item.groupLabel}</span>
        <span className="ms-auto shrink-0 tabular-nums">{timeText}</span>
      </button>
      {expanded ? (
        <div className="flex flex-col gap-2.5 border-t border-border pt-2">
          {item.comments.map((comment) => (
            <div key={comment.id} className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-xs">
                <PullRequestActorAvatar actor={comment.actor} className="size-3.5" />
                <span className="font-medium text-foreground">
                  {comment.actor?.login ?? 'ghost'}
                </span>
                <span className="text-muted-foreground">
                  {formatRelativeTime(comment.timestamp, locale)}
                </span>
              </div>
              <PullRequestMarkdown text={comment.body} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
});
