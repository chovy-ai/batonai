import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Reply } from '../../icons';
import { Button } from '../button/button';
import { PullRequestCollapsedComment } from './pull-request-collapsed-comment';
import {
  PullRequestCommentCard,
  type PullRequestCommentCardLabels,
} from './pull-request-comment-card';
import { PullRequestMarkdownEditor } from './pull-request-markdown-editor';
import {
  buildThreadReplyEditorLabels,
  FALLBACK_THREAD_COMMENT_LABELS,
  type PullRequestReviewThreadCardLabels,
  type PullRequestReviewThreadCardProps,
  type PullRequestReviewThreadCommentView,
  type PullRequestReviewThreadView,
} from './pull-request-review-thread-types';

export type {
  PullRequestReviewThreadCardLabels,
  PullRequestReviewThreadCardProps,
  PullRequestReviewThreadCommentView,
  PullRequestReviewThreadView,
};

export const PullRequestReviewThreadCard = memo(function PullRequestReviewThreadCard({
  reviewThread,
  scopeKey = '',
  repoBaseUrl,
  showPathHeader = true,
  busy = false,
  locale = 'en-US',
  labels,
  onReply,
  onToggleResolved,
  onOpenExternal,
}: PullRequestReviewThreadCardProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');

  const commentLabels = useMemo<PullRequestCommentCardLabels>(
    () => ({
      ...(labels.commentCard ?? FALLBACK_THREAD_COMMENT_LABELS),
      outdated: labels.outdated,
    }),
    [labels.commentCard, labels.outdated],
  );

  const replyEditorLabels = useMemo(
    () => buildThreadReplyEditorLabels(labels, commentLabels),
    [commentLabels, labels],
  );

  const handleOpenReply = usePersistCallback(() => setReplyOpen(true));
  const handleCancelReply = usePersistCallback(() => {
    setReplyOpen(false);
    setReplyDraft('');
  });
  const handleSubmitReply = usePersistCallback(async () => {
    const trimmed = replyDraft.trim();
    if (!trimmed || busy) {
      return;
    }
    if ((await onReply(reviewThread.nativeRef, trimmed)) !== false) {
      setReplyDraft('');
      setReplyOpen(false);
    }
  });
  const handleToggleResolve = usePersistCallback(() => {
    void onToggleResolved(reviewThread.nativeRef, !reviewThread.isResolved);
  });

  const firstComment = reviewThread.comments[0];
  if (!firstComment) {
    return null;
  }
  const replies = reviewThread.comments.slice(1);
  const threadScope = `${scopeKey}:thread:${reviewThread.nativeRef}`;
  const path = showPathHeader ? reviewThread.path : undefined;
  const line = showPathHeader ? reviewThread.line : undefined;

  const resolveButton = (
    <Button
      size="xs"
      variant="ghost"
      className="shrink-0"
      disabled={busy}
      onClick={handleToggleResolve}
    >
      {reviewThread.isResolved ? labels.unresolve : labels.resolve}
    </Button>
  );

  const repliesNode =
    replies.length > 0 ? (
      <div className="ml-4 space-y-2 border-l-2 border-border/60 pl-3">
        {replies.map((reply) => (
          <PullRequestCommentCard
            key={reply.id}
            commentId={reply.id}
            scopeKey={threadScope}
            author={reply.author}
            body={reply.body}
            createdAt={reply.createdAt}
            updatedAt={reply.updatedAt}
            htmlUrl={reply.htmlUrl}
            repoBaseUrl={repoBaseUrl}
            locale={locale}
            labels={commentLabels}
            onOpenExternal={onOpenExternal}
          />
        ))}
      </div>
    ) : null;

  const replyControl = replyOpen ? (
    <div className="ml-4 border-l-2 border-border/60 pl-3">
      <PullRequestMarkdownEditor
        value={replyDraft}
        repoBaseUrl={repoBaseUrl}
        busy={busy}
        autoFocus
        minRows={3}
        labels={replyEditorLabels}
        onChange={setReplyDraft}
        onSubmit={handleSubmitReply}
        onCancel={handleCancelReply}
      />
    </div>
  ) : (
    <div className="ml-4 pl-3">
      <Button size="xs" variant="ghost-muted" disabled={busy} onClick={handleOpenReply}>
        <Reply aria-hidden className="size-3" />
        <span>{labels.replyAction}</span>
      </Button>
    </div>
  );

  if (reviewThread.isResolved) {
    const replyCountLabel =
      replies.length > 0
        ? (labels.replyCount?.(replies.length) ??
          `${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`)
        : undefined;
    return (
      <PullRequestCollapsedComment
        openKey={`${scopeKey}:thread:${reviewThread.nativeRef}`}
        author={firstComment.author}
        createdAt={firstComment.createdAt}
        htmlUrl={firstComment.htmlUrl}
        repoBaseUrl={repoBaseUrl}
        statusLabel={labels.resolved}
        body={firstComment.body}
        replyCountLabel={replyCountLabel}
        locationPath={showPathHeader ? reviewThread.path : undefined}
        locationLine={showPathHeader ? reviewThread.line : undefined}
        isOutdated={reviewThread.isOutdated}
        outdatedLabel={labels.outdated}
        openOnHostLabel={commentLabels.openOnHost}
        openProfileLabel={commentLabels.openProfile}
        showFullLabel={commentLabels.showFullComment}
        showLessLabel={commentLabels.showLess}
        resolveAction={resolveButton}
        replies={repliesNode}
        footer={replyControl}
        locale={locale}
        onOpenExternal={onOpenExternal}
      />
    );
  }

  return (
    <div className="space-y-2">
      <PullRequestCommentCard
        commentId={firstComment.id}
        scopeKey={threadScope}
        author={firstComment.author}
        body={firstComment.body}
        createdAt={firstComment.createdAt}
        updatedAt={firstComment.updatedAt}
        htmlUrl={firstComment.htmlUrl}
        repoBaseUrl={repoBaseUrl}
        locationPath={path}
        locationLine={line}
        isOutdated={reviewThread.isOutdated}
        headerActions={resolveButton}
        locale={locale}
        labels={commentLabels}
        onOpenExternal={onOpenExternal}
      />
      {repliesNode}
      {replyControl}
    </div>
  );
});
