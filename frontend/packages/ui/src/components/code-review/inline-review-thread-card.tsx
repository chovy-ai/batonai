import {
  type ChangeEvent,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Circle, CircleCheck } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { PullRequestActorAvatar } from '../pull-request/pull-request-actor-avatar';
import { PullRequestMarkdown } from '../pull-request/pull-request-markdown';
import { formatRelativeTime } from '../pull-request/pull-request-presentation';
import { Textarea } from '../textarea/textarea';
import { isCommentSubmitShortcut } from './comment-submit-shortcut';
import {
  getUnsentInlineReply,
  type InlineReviewThreadCardLabels,
  type InlineReviewThreadCardProps,
  subscribeUnsentInlineReplies,
  updateUnsentInlineReply,
} from './inline-review-reply-store';

export type { InlineReviewThreadCardLabels, InlineReviewThreadCardProps };

export const InlineReviewThreadCard = memo(function InlineReviewThreadCard({
  scopeKey = 'default',
  reviewThread,
  busy = false,
  hidden,
  locale = 'en-US',
  labels,
  onReply,
  onToggleResolved,
}: InlineReviewThreadCardProps) {
  const [expanded, setExpanded] = useState(hidden !== undefined || !reviewThread.isResolved);
  const replyKey = `${scopeKey}:${reviewThread.nativeRef}`;
  const { text: reply, open: replying } = useSyncExternalStore(
    subscribeUnsentInlineReplies,
    () => getUnsentInlineReply(replyKey),
    () => getUnsentInlineReply(replyKey),
  );
  const sendingRef = useRef(false);

  const handlePointerDown = usePersistCallback((event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
  });
  const handleToggleExpand = usePersistCallback(() => setExpanded((current) => !current));
  const handleToggleResolve = usePersistCallback(() => {
    void onToggleResolved(reviewThread.nativeRef, !reviewThread.isResolved);
  });
  const handleOpenReply = usePersistCallback(() =>
    updateUnsentInlineReply(replyKey, { open: true }),
  );
  const handleCancelReply = usePersistCallback(() =>
    updateUnsentInlineReply(replyKey, { open: false }),
  );
  const handleReplyChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    updateUnsentInlineReply(replyKey, { text: event.currentTarget.value });
  });
  const handleSubmitReply = usePersistCallback(async () => {
    const trimmed = reply.trim();
    if (!trimmed || busy || sendingRef.current) {
      return;
    }
    sendingRef.current = true;
    const ok = await onReply(reviewThread.nativeRef, trimmed);
    sendingRef.current = false;
    if (ok !== false) {
      updateUnsentInlineReply(replyKey, { text: '', open: false });
    }
  });
  const handleReplyKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      handleCancelReply();
      return;
    }
    if (isCommentSubmitShortcut(event, reply, busy)) {
      event.preventDefault();
      void handleSubmitReply();
    }
  });

  if (hidden) {
    return null;
  }

  return (
    <div
      contentEditable={false}
      onPointerDown={handlePointerDown}
      className={cn(
        'mx-3 my-2 rounded-xl border border-border/70 bg-background p-3 font-sans text-sm text-foreground shadow-sm',
        !expanded && 'py-1',
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {reviewThread.isResolved ? (
          <CircleCheck aria-hidden className="size-3.5 text-success-foreground" />
        ) : (
          <Circle aria-hidden className="size-3.5" />
        )}
        <button
          type="button"
          className="cursor-pointer hover:text-foreground"
          aria-expanded={expanded}
          onClick={handleToggleExpand}
        >
          {reviewThread.isResolved ? labels.resolved : labels.open} ·{' '}
          {labels.commentCount(reviewThread.comments.length)}
        </button>
        {reviewThread.isOutdated ? <span>{labels.outdated}</span> : null}
        <Button
          size="compact"
          variant="ghost"
          className="ms-auto"
          disabled={busy}
          onClick={handleToggleResolve}
        >
          {reviewThread.isResolved ? labels.unresolve : labels.resolve}
        </Button>
      </div>

      {expanded ? (
        <>
          <div className="mt-2 space-y-3">
            {reviewThread.comments.map((comment) => (
              <article key={comment.id} className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <PullRequestActorAvatar actor={comment.author} className="size-4" />
                    <span>{comment.author?.login ?? 'ghost'}</span>
                  </span>
                  {comment.createdAt ? (
                    <span>{formatRelativeTime(comment.createdAt, locale)}</span>
                  ) : null}
                </div>
                <div className="mt-1 text-sm">
                  <PullRequestMarkdown text={comment.body} />
                </div>
              </article>
            ))}
          </div>

          {replying ? (
            <div className="mt-2 caret-foreground">
              <Textarea
                value={reply}
                rows={2}
                size="sm"
                autoFocus
                disabled={busy}
                placeholder={labels.replyPlaceholder}
                aria-label={labels.replyPlaceholder}
                onChange={handleReplyChange}
                onKeyDown={handleReplyKeyDown}
                className="min-h-14 resize-y text-xs"
              />
              <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                <Button size="xs" variant="ghost" onClick={handleCancelReply}>
                  {labels.cancel}
                </Button>
                <Button
                  size="xs"
                  disabled={busy || reply.trim().length === 0}
                  onClick={handleSubmitReply}
                >
                  {labels.replyAction}
                </Button>
              </div>
            </div>
          ) : (
            <Button size="xs" variant="ghost" className="mt-2" onClick={handleOpenReply}>
              {labels.replyAction}
            </Button>
          )}
        </>
      ) : null}
    </div>
  );
});
