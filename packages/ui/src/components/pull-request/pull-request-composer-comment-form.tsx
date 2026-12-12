import { type ChangeEvent, type KeyboardEvent, type MouseEvent, memo, type RefObject } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { GitPullRequestArrow, GitPullRequestClosed, Send } from '../../icons';
import { Button } from '../button/button';
import { Textarea } from '../textarea/textarea';
import { useInlineActionConfirm } from './use-inline-action-confirm';

export interface PullRequestComposerCommentFormLabels {
  readonly commentPlaceholder: string;
  readonly submitComment: string;
  readonly posting?: string;
  readonly closeWithComment?: string;
  readonly confirmClose?: string;
  readonly closing?: string;
  readonly reopenWithComment?: string;
  readonly reopening?: string;
}

export interface PullRequestComposerCommentFormProps {
  readonly scopeKey: string;
  readonly body: string;
  readonly busy: boolean;
  readonly followUpAction?: 'close' | 'reopen' | null;
  readonly submittingAction?: 'comment' | 'close' | 'reopen' | null;
  readonly textareaRef?: RefObject<HTMLTextAreaElement | null>;
  readonly labels: PullRequestComposerCommentFormLabels;
  readonly onBodyChange: (body: string) => void;
  readonly onSubmitComment: () => void;
  readonly onCommentAction?: (action: 'close' | 'reopen') => void;
}

function resolveCloseButtonLabel(
  labels: PullRequestComposerCommentFormLabels,
  submittingAction: 'comment' | 'close' | 'reopen' | null,
  armed: boolean,
): string {
  if (submittingAction === 'close') {
    return labels.closing ?? 'Closing…';
  }
  if (armed) {
    return labels.confirmClose ?? 'Confirm close?';
  }
  return labels.closeWithComment ?? 'Close with comment';
}

function isPrimarySubmitShortcut(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
  if (event.nativeEvent.isComposing || event.keyCode === 229) {
    return false;
  }
  return (
    event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey
  );
}

export const PullRequestComposerCommentForm = memo(function PullRequestComposerCommentForm({
  scopeKey,
  body,
  busy,
  followUpAction = null,
  submittingAction = null,
  textareaRef,
  labels,
  onBodyChange,
  onSubmitComment,
  onCommentAction,
}: PullRequestComposerCommentFormProps) {
  const confirm = useInlineActionConfirm(`composer-comment:${scopeKey}`);
  const locked = busy || submittingAction !== null;
  const submitDisabled = locked || body.trim().length === 0;

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    onBodyChange(event.currentTarget.value);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isPrimarySubmitShortcut(event)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat && !submitDisabled) {
      onSubmitComment();
    }
  });

  const handleCloseConfirmed = usePersistCallback(() => {
    if (!submitDisabled) {
      onCommentAction?.('close');
    }
  });

  const handleCloseClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    confirm.trigger('close', event.currentTarget, handleCloseConfirmed);
  });

  const handleReopenClick = usePersistCallback(() => {
    if (!submitDisabled) {
      onCommentAction?.('reopen');
    }
  });

  const closeArmed = confirm.isArmed('close');
  const closeLabel = labels.closeWithComment ?? 'Close with comment';
  const activeCloseLabel = resolveCloseButtonLabel(labels, submittingAction, closeArmed);
  const reopenLabel =
    submittingAction === 'reopen'
      ? (labels.reopening ?? 'Reopening…')
      : (labels.reopenWithComment ?? 'Reopen with comment');

  return (
    <div className="space-y-2">
      <Textarea
        ref={textareaRef}
        disabled={locked}
        value={body}
        rows={3}
        placeholder={labels.commentPlaceholder}
        aria-label={labels.commentPlaceholder}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className="resize-y text-sm"
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {followUpAction === 'close' && onCommentAction ? (
          <Button
            ref={confirm.getRef('close')}
            size="xs"
            variant="destructive-outline"
            disabled={submitDisabled}
            onClick={handleCloseClick}
            onBlur={confirm.disarm}
          >
            <GitPullRequestClosed aria-hidden className="size-3.5" />
            <span className="inline-grid">
              <span aria-hidden className="invisible col-start-1 row-start-1">
                {closeLabel}
              </span>
              <span className="col-start-1 row-start-1">{activeCloseLabel}</span>
            </span>
          </Button>
        ) : null}
        {followUpAction === 'reopen' && onCommentAction ? (
          <Button size="xs" variant="outline" disabled={submitDisabled} onClick={handleReopenClick}>
            <GitPullRequestArrow aria-hidden className="size-3.5" />
            <span>{reopenLabel}</span>
          </Button>
        ) : null}
        <Button size="xs" variant="outline" disabled={submitDisabled} onClick={onSubmitComment}>
          <Send aria-hidden className="size-3.5" />
          <span>
            {submittingAction === 'comment' ? (labels.posting ?? 'Posting…') : labels.submitComment}
          </span>
        </Button>
      </div>
    </div>
  );
});
