import { memo } from 'react';
import { Badge } from '../badge/badge';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import { PullRequestMarkdown } from './pull-request-markdown';
import { formatRelativeTime, type PullRequestActorView } from './pull-request-presentation';

export interface PullRequestReviewCardProps {
  readonly author?: PullRequestActorView;
  readonly state: string;
  readonly verdictLabel: string;
  readonly body: string;
  readonly submittedAt?: string;
  readonly locale?: string;
}

function resolveBadgeVariant(state: string): 'success' | 'error' | 'secondary' {
  const upper = state.toUpperCase();
  if (upper === 'APPROVED') {
    return 'success';
  }
  if (upper === 'CHANGES_REQUESTED') {
    return 'error';
  }
  return 'secondary';
}

export const PullRequestReviewCard = memo(function PullRequestReviewCard({
  author,
  state,
  verdictLabel,
  body,
  submittedAt = '',
  locale = 'en-US',
}: PullRequestReviewCardProps) {
  const timeLabel = formatRelativeTime(submittedAt, locale);

  return (
    <article className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <header className="flex flex-wrap items-center gap-2 text-xs">
        <PullRequestActorAvatar actor={author} />
        <span className="font-medium text-foreground">{author?.login ?? 'ghost'}</span>
        <Badge size="sm" variant={resolveBadgeVariant(state)}>
          {verdictLabel}
        </Badge>
        {timeLabel ? <span className="text-muted-foreground">{timeLabel}</span> : null}
      </header>
      {body.trim() ? <PullRequestMarkdown text={body} /> : null}
    </article>
  );
});
