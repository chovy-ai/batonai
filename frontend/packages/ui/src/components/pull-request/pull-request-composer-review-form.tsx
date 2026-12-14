import { type ChangeEvent, type KeyboardEvent, memo, type RefObject } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, CircleX, MessageSquare } from '../../icons';
import { Button } from '../button/button';
import { Select } from '../select/select';
import { SelectItem } from '../select/select-item';
import { SelectPopup } from '../select/select-popup';
import { SelectTrigger } from '../select/select-trigger';
import { Textarea } from '../textarea/textarea';
import {
  PullRequestComposerPendingList,
  type PullRequestPendingCommentView,
} from './pull-request-composer-pending-list';
import type { PullRequestReviewEventKind } from './pull-request-composer-types';

export type { PullRequestPendingCommentView };

export interface PullRequestComposerReviewFormLabels {
  readonly reviewPlaceholder: string;
  readonly reviewPlaceholderOptional?: string;
  readonly submitReview: string;
  readonly submitting?: string;
  readonly approve: string;
  readonly requestChanges: string;
  readonly commentOnly: string;
  readonly verdictAriaLabel?: string;
  readonly removePendingAria?: string;
}

export interface PullRequestComposerReviewFormProps {
  readonly body: string;
  readonly reviewEvent: PullRequestReviewEventKind;
  readonly pendingComments: readonly PullRequestPendingCommentView[];
  readonly pendingCommentCount: number;
  readonly busy: boolean;
  readonly textareaRef?: RefObject<HTMLTextAreaElement | null>;
  readonly labels: PullRequestComposerReviewFormLabels;
  readonly onBodyChange: (body: string) => void;
  readonly onReviewEventChange: (event: PullRequestReviewEventKind) => void;
  readonly onRemovePendingComment?: (id: string) => void;
  readonly onSubmitReview: () => void;
}

function renderVerdictIcon(kind: PullRequestReviewEventKind) {
  if (kind === 'approve') {
    return <Check aria-hidden className="size-3" />;
  }
  if (kind === 'request_changes') {
    return <CircleX aria-hidden className="size-3" />;
  }
  return <MessageSquare aria-hidden className="size-3" />;
}

export const PullRequestComposerReviewForm = memo(function PullRequestComposerReviewForm({
  body,
  reviewEvent,
  pendingComments,
  pendingCommentCount,
  busy,
  textareaRef,
  labels,
  onBodyChange,
  onReviewEventChange,
  onRemovePendingComment,
  onSubmitReview,
}: PullRequestComposerReviewFormProps) {
  const effectivePending = Math.max(pendingCommentCount, pendingComments.length);
  const canSubmit =
    !busy && (reviewEvent === 'approve' || body.trim().length > 0 || effectivePending > 0);
  const summaryOptional = reviewEvent === 'approve' || effectivePending > 0;
  const placeholder = summaryOptional
    ? (labels.reviewPlaceholderOptional ?? labels.reviewPlaceholder)
    : labels.reviewPlaceholder;

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    onBodyChange(event.currentTarget.value);
  });

  const handleVerdictChange = usePersistCallback((value: unknown) => {
    if (value === 'comment' || value === 'approve' || value === 'request_changes') {
      onReviewEventChange(value);
    }
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) {
      return;
    }
    if (
      event.key === 'Enter' &&
      (event.metaKey || event.ctrlKey) &&
      !event.shiftKey &&
      !event.altKey &&
      canSubmit
    ) {
      event.preventDefault();
      event.stopPropagation();
      onSubmitReview();
    }
  });

  const verdictLabel =
    reviewEvent === 'approve'
      ? labels.approve
      : reviewEvent === 'request_changes'
        ? labels.requestChanges
        : labels.commentOnly;

  return (
    <div className="space-y-2">
      <PullRequestComposerPendingList
        items={pendingComments}
        busy={busy}
        removeAriaLabel={labels.removePendingAria ?? 'Remove comment'}
        onRemove={onRemovePendingComment}
      />
      <Textarea
        ref={textareaRef}
        disabled={busy}
        value={body}
        rows={3}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className="resize-y text-sm"
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Select value={reviewEvent} disabled={busy} onValueChange={handleVerdictChange}>
          <SelectTrigger
            size="xs"
            className="w-auto min-w-0"
            aria-label={labels.verdictAriaLabel ?? 'Review verdict'}
          >
            <span className="flex items-center gap-1.5">
              {renderVerdictIcon(reviewEvent)}
              <span>{verdictLabel}</span>
            </span>
          </SelectTrigger>
          <SelectPopup side="top" alignItemWithTrigger={false}>
            <SelectItem value="comment">
              <span className="flex items-center gap-1.5">
                {renderVerdictIcon('comment')}
                <span>{labels.commentOnly}</span>
              </span>
            </SelectItem>
            <SelectItem value="approve">
              <span className="flex items-center gap-1.5">
                {renderVerdictIcon('approve')}
                <span>{labels.approve}</span>
              </span>
            </SelectItem>
            <SelectItem value="request_changes">
              <span className="flex items-center gap-1.5">
                {renderVerdictIcon('request_changes')}
                <span>{labels.requestChanges}</span>
              </span>
            </SelectItem>
          </SelectPopup>
        </Select>
        <Button size="xs" variant="default" disabled={!canSubmit} onClick={onSubmitReview}>
          {busy && labels.submitting ? labels.submitting : labels.submitReview}
        </Button>
      </div>
    </div>
  );
});
