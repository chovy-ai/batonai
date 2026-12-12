import { type ChangeEvent, type KeyboardEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { MessageSquare, ShieldCheck } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Textarea } from '../textarea/textarea';

export type PullRequestReviewEventKind = 'approve' | 'request_changes' | 'comment';

export interface PullRequestComposerBarLabels {
  readonly commentMode: string;
  readonly reviewMode: string;
  readonly commentPlaceholder: string;
  readonly reviewPlaceholder: string;
  readonly submitComment: string;
  readonly submitReview: string;
  readonly approve: string;
  readonly requestChanges: string;
  readonly commentOnly: string;
  readonly pendingCountLabel?: string;
}

export interface PullRequestComposerBarProps {
  readonly commentBody: string;
  readonly reviewBody: string;
  readonly reviewEvent: PullRequestReviewEventKind;
  readonly pendingCommentCount: number;
  readonly busy?: boolean;
  readonly labels: PullRequestComposerBarLabels;
  readonly onCommentBodyChange: (body: string) => void;
  readonly onReviewBodyChange: (body: string) => void;
  readonly onReviewEventChange: (event: PullRequestReviewEventKind) => void;
  readonly onSubmitComment: () => void;
  readonly onSubmitReview: () => void;
}

export const PullRequestComposerBar = memo(function PullRequestComposerBar({
  commentBody,
  reviewBody,
  reviewEvent,
  pendingCommentCount,
  busy = false,
  labels,
  onCommentBodyChange,
  onReviewBodyChange,
  onReviewEventChange,
  onSubmitComment,
  onSubmitReview,
}: PullRequestComposerBarProps) {
  const [mode, setMode] = useState<'comment' | 'review'>(
    pendingCommentCount > 0 ? 'review' : 'comment',
  );

  const handleModeComment = usePersistCallback(() => setMode('comment'));
  const handleModeReview = usePersistCallback(() => setMode('review'));
  const handleSelectApprove = usePersistCallback(() => onReviewEventChange('approve'));
  const handleSelectChanges = usePersistCallback(() => onReviewEventChange('request_changes'));
  const handleSelectComment = usePersistCallback(() => onReviewEventChange('comment'));

  const handleTextChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    const next = event.currentTarget.value;
    if (mode === 'comment') {
      onCommentBodyChange(next);
    } else {
      onReviewBodyChange(next);
    }
  });

  const isReview = mode === 'review';
  const activeBody = isReview ? reviewBody : commentBody;
  const activePlaceholder = isReview ? labels.reviewPlaceholder : labels.commentPlaceholder;
  const submitLabel = isReview ? labels.submitReview : labels.submitComment;
  const canSubmit = isReview
    ? !busy &&
      (reviewEvent === 'approve' || reviewBody.trim().length > 0 || pendingCommentCount > 0)
    : !busy && commentBody.trim().length > 0;

  const handleSubmit = usePersistCallback(() => {
    if (!canSubmit) {
      return;
    }
    if (isReview) {
      onSubmitReview();
    } else {
      onSubmitComment();
    }
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      handleSubmit();
    }
  });

  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-border bg-background px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button size="xs" variant={isReview ? 'ghost' : 'secondary'} onClick={handleModeComment}>
            <MessageSquare aria-hidden className="size-3.5" />
            <span>{labels.commentMode}</span>
          </Button>
          <Button size="xs" variant={isReview ? 'secondary' : 'ghost'} onClick={handleModeReview}>
            <ShieldCheck aria-hidden className="size-3.5" />
            <span>{labels.reviewMode}</span>
            {pendingCommentCount > 0 ? (
              <Badge size="sm" variant="info">
                {pendingCommentCount}
              </Badge>
            ) : null}
          </Button>
        </div>
        {isReview ? (
          <div className="flex items-center gap-1">
            <Button
              size="xs"
              variant={reviewEvent === 'approve' ? 'default' : 'outline'}
              onClick={handleSelectApprove}
            >
              {labels.approve}
            </Button>
            <Button
              size="xs"
              variant={reviewEvent === 'request_changes' ? 'destructive' : 'outline'}
              onClick={handleSelectChanges}
            >
              {labels.requestChanges}
            </Button>
            <Button
              size="xs"
              variant={reviewEvent === 'comment' ? 'secondary' : 'outline'}
              onClick={handleSelectComment}
            >
              {labels.commentOnly}
            </Button>
          </div>
        ) : null}
      </div>
      <Textarea
        value={activeBody}
        rows={2}
        disabled={busy}
        placeholder={activePlaceholder}
        aria-label={activePlaceholder}
        onChange={handleTextChange}
        onKeyDown={handleKeyDown}
        className="min-h-16 resize-y text-sm"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs text-muted-foreground">
          {isReview && pendingCommentCount > 0 ? labels.pendingCountLabel : ''}
        </span>
        <Button size="xs" variant="default" disabled={!canSubmit} onClick={handleSubmit}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
});
