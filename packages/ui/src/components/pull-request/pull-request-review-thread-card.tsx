import { type ChangeEvent, type KeyboardEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { CheckCircle2, FileCode2, RotateCcw } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import { PullRequestMarkdown } from './pull-request-markdown';
import { formatRelativeTime, type PullRequestActorView } from './pull-request-presentation';

export interface PullRequestReviewThreadCommentView {
  readonly id: number;
  readonly author?: PullRequestActorView;
  readonly body: string;
  readonly createdAt?: string;
}

export interface PullRequestReviewThreadView {
  readonly nativeRef: string;
  readonly path: string;
  readonly line: number;
  readonly isResolved: boolean;
  readonly isOutdated: boolean;
  readonly comments: readonly PullRequestReviewThreadCommentView[];
}

export interface PullRequestReviewThreadCardLabels {
  readonly resolved: string;
  readonly outdated: string;
  readonly resolve: string;
  readonly unresolve: string;
  readonly replyPlaceholder: string;
  readonly replyAction: string;
  readonly showMoreReplies: (count: number) => string;
}

export interface PullRequestReviewThreadCardProps {
  readonly reviewThread: PullRequestReviewThreadView;
  readonly showPathHeader?: boolean;
  readonly busy?: boolean;
  readonly locale?: string;
  readonly labels: PullRequestReviewThreadCardLabels;
  readonly onReply: (nativeRef: string, body: string) => Promise<boolean> | boolean;
  readonly onToggleResolved: (nativeRef: string, resolved: boolean) => Promise<boolean> | boolean;
}

export const PullRequestReviewThreadCard = memo(function PullRequestReviewThreadCard({
  reviewThread,
  showPathHeader = true,
  busy = false,
  locale = 'en-US',
  labels,
  onReply,
  onToggleResolved,
}: PullRequestReviewThreadCardProps) {
  const [replyDraft, setReplyDraft] = useState('');
  const [expandedAll, setExpandedAll] = useState(false);

  const handleReplyChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setReplyDraft(event.currentTarget.value);
  });

  const handleSubmitReply = usePersistCallback(async () => {
    const trimmed = replyDraft.trim();
    if (!trimmed || busy) {
      return;
    }
    const ok = await onReply(reviewThread.nativeRef, trimmed);
    if (ok !== false) {
      setReplyDraft('');
    }
  });

  const handleReplyKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey || !event.shiftKey)) {
      event.preventDefault();
      void handleSubmitReply();
    }
  });

  const handleToggleResolve = usePersistCallback(() => {
    void onToggleResolved(reviewThread.nativeRef, !reviewThread.isResolved);
  });

  const handleExpandAll = usePersistCallback(() => setExpandedAll(true));

  const total = reviewThread.comments.length;
  const collapseMiddle = !expandedAll && total > 3;
  const firstComment = reviewThread.comments[0];
  const hiddenCount = collapseMiddle ? total - 2 : 0;
  const trailingComments = collapseMiddle
    ? reviewThread.comments.slice(-1)
    : reviewThread.comments.slice(1);

  return (
    <article className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <header className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-1.5">
          {showPathHeader && reviewThread.path ? (
            <span className="inline-flex min-w-0 items-center gap-1 font-mono text-2xs text-muted-foreground">
              <FileCode2 aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">{reviewThread.path}</span>
              {reviewThread.line > 0 ? (
                <span className="shrink-0">:{reviewThread.line}</span>
              ) : null}
            </span>
          ) : null}
          {reviewThread.isResolved ? (
            <Badge size="sm" variant="success">
              {labels.resolved}
            </Badge>
          ) : null}
          {reviewThread.isOutdated ? (
            <Badge size="sm" variant="secondary">
              {labels.outdated}
            </Badge>
          ) : null}
        </div>
        <Button size="xs" variant="ghost" disabled={busy} onClick={handleToggleResolve}>
          {reviewThread.isResolved ? (
            <RotateCcw aria-hidden className="size-3" />
          ) : (
            <CheckCircle2 aria-hidden className="size-3" />
          )}
          <span>{reviewThread.isResolved ? labels.unresolve : labels.resolve}</span>
        </Button>
      </header>
      <div className="flex flex-col gap-2.5">
        {firstComment ? (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-xs">
              <PullRequestActorAvatar actor={firstComment.author} className="size-3.5" />
              <span className="font-medium text-foreground">
                {firstComment.author?.login ?? 'ghost'}
              </span>
              <span className="text-muted-foreground">
                {formatRelativeTime(firstComment.createdAt ?? '', locale)}
              </span>
            </div>
            <PullRequestMarkdown text={firstComment.body} />
          </div>
        ) : null}
        {hiddenCount > 0 ? (
          <Button size="xs" variant="ghost" className="self-start" onClick={handleExpandAll}>
            {labels.showMoreReplies(hiddenCount)}
          </Button>
        ) : null}
        {trailingComments.map((comment) => (
          <div key={comment.id} className="flex flex-col gap-1 border-t border-border pt-2">
            <div className="flex items-center gap-1.5 text-xs">
              <PullRequestActorAvatar actor={comment.author} className="size-3.5" />
              <span className="font-medium text-foreground">
                {comment.author?.login ?? 'ghost'}
              </span>
              <span className="text-muted-foreground">
                {formatRelativeTime(comment.createdAt ?? '', locale)}
              </span>
            </div>
            <PullRequestMarkdown text={comment.body} />
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1.5 border-t border-border pt-2">
        <Input
          value={replyDraft}
          disabled={busy}
          placeholder={labels.replyPlaceholder}
          aria-label={labels.replyPlaceholder}
          onChange={handleReplyChange}
          onKeyDown={handleReplyKeyDown}
          className="h-7 min-w-0 flex-1 text-xs"
        />
        <Button
          size="xs"
          variant="outline"
          disabled={busy || replyDraft.trim().length === 0}
          onClick={handleSubmitReply}
        >
          {labels.replyAction}
        </Button>
      </div>
    </article>
  );
});
