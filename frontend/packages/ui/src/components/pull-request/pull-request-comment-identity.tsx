import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Link } from '../link/link';
import { formatFullTimestamp } from '../message/message-time';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestActorLabel } from './pull-request-actor-label';
import { formatRelativeTime, type PullRequestActorView } from './pull-request-presentation';

export interface PullRequestCommentIdentityProps {
  readonly author?: PullRequestActorView;
  readonly createdAt?: string;
  readonly updatedAt?: string;
  readonly htmlUrl?: string;
  readonly locale?: string;
  readonly openProfileLabel?: string;
  readonly openOnHostLabel?: string;
  readonly editedLabel?: string;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestCommentIdentity = memo(function PullRequestCommentIdentity({
  author,
  createdAt = '',
  updatedAt,
  htmlUrl,
  locale = 'en-US',
  openProfileLabel,
  openOnHostLabel,
  editedLabel = 'edited',
  onOpenExternal,
}: PullRequestCommentIdentityProps) {
  const handleOpenComment = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    if (!htmlUrl || !onOpenExternal) {
      return;
    }
    event.preventDefault();
    onOpenExternal(htmlUrl);
  });

  const timeLabel = formatRelativeTime(createdAt, locale);
  const fullTime = createdAt ? formatFullTimestamp(createdAt) : '';
  const isEdited = Boolean(updatedAt && createdAt && updatedAt !== createdAt);
  const tooltip = [fullTime, isEdited ? editedLabel : '', htmlUrl ? (openOnHostLabel ?? '') : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
      <PullRequestActorLabel
        actor={author}
        openProfileLabel={openProfileLabel}
        onOpenProfile={onOpenExternal}
        className="max-w-full"
      />
      {timeLabel ? (
        <SharedTooltipTrigger label={tooltip || timeLabel}>
          {htmlUrl ? (
            <Link
              href={htmlUrl}
              target="_blank"
              onClick={handleOpenComment}
              className="text-muted-foreground no-underline hover:text-foreground hover:underline"
            >
              <time dateTime={createdAt}>{timeLabel}</time>
            </Link>
          ) : (
            <span className="text-muted-foreground">
              <time dateTime={createdAt}>{timeLabel}</time>
            </span>
          )}
        </SharedTooltipTrigger>
      ) : null}
    </span>
  );
});
