import { memo, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { MessageSquare, Trash2, X } from '../../icons';
import { Button } from '../button/button';
import { OpenPopupRegistration } from '../overlay-support/open-popup-registration';
import { Popover } from '../popover/popover';
import { PopoverClose } from '../popover/popover-close';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle-group/toggle';
import { ToggleGroup } from '../toggle-group/toggle-group';
import { PullRequestComposerCommentForm } from './pull-request-composer-comment-form';
import { PullRequestComposerReviewForm } from './pull-request-composer-review-form';
import {
  formatReviewToggleLabel,
  formatTriggerAriaLabel,
  type PullRequestComposerBarLabels,
  type PullRequestComposerBarProps,
  type PullRequestReviewEventKind,
} from './pull-request-composer-types';

export type {
  PullRequestComposerBarLabels,
  PullRequestComposerBarProps,
  PullRequestReviewEventKind,
};

const EMPTY_PENDING_COMMENTS: readonly never[] = [];

export const PullRequestComposerBar = memo(function PullRequestComposerBar({
  scopeKey = '',
  commentBody,
  reviewBody,
  reviewEvent,
  pendingCommentCount,
  pendingComments = EMPTY_PENDING_COMMENTS,
  followUpAction = null,
  submittingAction = null,
  openReviewRequest,
  defaultOpen = false,
  busy = false,
  labels,
  onCommentBodyChange,
  onReviewBodyChange,
  onReviewEventChange,
  onRemovePendingComment,
  onClearPendingComments,
  onSubmitComment,
  onCommentAction,
  onSubmitReview,
}: PullRequestComposerBarProps) {
  const effectivePending = Math.max(pendingCommentCount, pendingComments.length);
  const reviewStarted = effectivePending > 0 || reviewBody.trim().length > 0;
  const [open, setOpen] = useState(defaultOpen);
  const [mode, setMode] = useState<'comment' | 'review'>(reviewStarted ? 'review' : 'comment');
  const [answeredOpenRequest, setAnsweredOpenRequest] = useState(openReviewRequest);
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const reviewRef = useRef<HTMLTextAreaElement>(null);

  if (openReviewRequest !== answeredOpenRequest) {
    setAnsweredOpenRequest(openReviewRequest);
    if (openReviewRequest !== undefined && openReviewRequest > 0) {
      setMode('review');
      setOpen(true);
    }
  }

  const modeValue = useMemo(() => [mode], [mode]);

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    if (nextOpen) {
      setMode(reviewStarted ? 'review' : 'comment');
    }
    setOpen(nextOpen);
  });
  const handleModeChange = usePersistCallback((next: string[]) => {
    const selected = next[0];
    if (selected === 'comment' || selected === 'review') {
      setMode(selected);
    }
  });
  const handleSubmitComment = usePersistCallback(async () => {
    if ((await onSubmitComment()) !== false) {
      setOpen(false);
    }
  });
  const handleCommentAction = usePersistCallback(async (action: 'close' | 'reopen') => {
    if ((await onCommentAction?.(action)) !== false) {
      setOpen(false);
    }
  });
  const handleSubmitReview = usePersistCallback(async () => {
    if ((await onSubmitReview()) !== false) {
      setOpen(false);
    }
  });

  const reviewToggleLabel = formatReviewToggleLabel(labels, effectivePending);
  const triggerAriaLabel = formatTriggerAriaLabel(labels, effectivePending);

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      {open ? <OpenPopupRegistration /> : null}
      <div className="relative">
        <PopoverTrigger
          render={<Button size="icon" variant="glass" aria-label={triggerAriaLabel} />}
        >
          <MessageSquare aria-hidden className="size-4" />
        </PopoverTrigger>
        {effectivePending > 0 ? (
          <span
            aria-hidden
            className="pointer-events-none absolute -top-1 -right-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-info px-1 text-3xs font-semibold tabular-nums text-primary-foreground"
          >
            {effectivePending}
          </span>
        ) : null}
      </div>
      <PopoverPopup
        keepMounted
        side="top"
        align="end"
        sideOffset={8}
        width="lg"
        initialFocus={mode === 'review' ? reviewRef : commentRef}
        aria-label={labels.triggerAriaLabel ?? labels.commentMode}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <ToggleGroup
            aria-label={labels.modeAriaLabel ?? labels.commentMode}
            variant="segmented"
            value={modeValue}
            onValueChange={handleModeChange}
          >
            <Toggle value="comment">{labels.commentMode}</Toggle>
            <Toggle value="review">{reviewToggleLabel}</Toggle>
          </ToggleGroup>
          <div className="flex items-center gap-1">
            {mode === 'review' && effectivePending > 0 && onClearPendingComments ? (
              <SharedTooltipTrigger
                label={labels.discardPending ?? 'Discard pending line comments'}
              >
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={labels.discardPending ?? 'Discard pending line comments'}
                  disabled={busy}
                  onClick={onClearPendingComments}
                >
                  <Trash2 aria-hidden className="size-3.5" />
                </Button>
              </SharedTooltipTrigger>
            ) : null}
            <PopoverClose
              render={<Button size="icon-xs" variant="ghost" />}
              aria-label={labels.closeComposer ?? 'Close composer'}
            >
              <X aria-hidden className="size-3.5" />
            </PopoverClose>
          </div>
        </div>
        <div hidden={mode !== 'review'}>
          <PullRequestComposerReviewForm
            body={reviewBody}
            reviewEvent={reviewEvent}
            pendingComments={pendingComments}
            pendingCommentCount={effectivePending}
            busy={busy}
            textareaRef={reviewRef}
            labels={labels}
            onBodyChange={onReviewBodyChange}
            onReviewEventChange={onReviewEventChange}
            onRemovePendingComment={onRemovePendingComment}
            onSubmitReview={handleSubmitReview}
          />
        </div>
        <div hidden={mode !== 'comment'}>
          <PullRequestComposerCommentForm
            scopeKey={scopeKey}
            body={commentBody}
            busy={busy}
            followUpAction={followUpAction}
            submittingAction={submittingAction}
            textareaRef={commentRef}
            labels={labels}
            onBodyChange={onCommentBodyChange}
            onSubmitComment={handleSubmitComment}
            onCommentAction={onCommentAction ? handleCommentAction : undefined}
          />
        </div>
      </PopoverPopup>
    </Popover>
  );
});
