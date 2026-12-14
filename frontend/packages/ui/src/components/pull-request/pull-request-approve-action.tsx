import { type MouseEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, MessageSquare } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { toastManager } from '../toast/toast-store';
import { useInlineActionConfirm } from './use-inline-action-confirm';

export interface PullRequestApproveActionLabels {
  readonly approve: string;
  readonly approving: string;
  readonly confirmApprove: string;
  readonly approved: string;
  readonly finishReview: string;
  readonly approvedToastTitle: string;
  readonly approveFailedTitle: string;
}

export interface PullRequestApproveActionProps {
  readonly pullRequestKey: string;
  readonly state: 'approve' | 'approved';
  readonly hasPendingDraft?: boolean;
  readonly emphasized?: boolean;
  readonly busy?: boolean;
  readonly labels: PullRequestApproveActionLabels;
  readonly onApprove: () => Promise<boolean> | boolean;
  readonly onFinishReview?: () => void;
}

export const PullRequestApproveAction = memo(function PullRequestApproveAction({
  pullRequestKey,
  state,
  hasPendingDraft = false,
  emphasized = false,
  busy = false,
  labels,
  onApprove,
  onFinishReview,
}: PullRequestApproveActionProps) {
  const inlineConfirm = useInlineActionConfirm(pullRequestKey);
  const [submitting, setSubmitting] = useState(false);
  const variant = emphasized ? 'default' : 'outline';

  const handleFinish = usePersistCallback(() => {
    onFinishReview?.();
  });

  const handleApproveConfirm = usePersistCallback(async () => {
    if (submitting || busy) {
      return;
    }
    setSubmitting(true);
    try {
      const ok = await onApprove();
      if (ok !== false) {
        toastManager.add({ type: 'success', title: labels.approvedToastTitle });
      } else {
        toastManager.add({ type: 'error', title: labels.approveFailedTitle });
      }
    } catch (error) {
      toastManager.add({
        type: 'error',
        title: labels.approveFailedTitle,
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSubmitting(false);
    }
  });

  const handleApproveClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    inlineConfirm.trigger('approve-review', event.currentTarget, () => {
      void handleApproveConfirm();
    });
  });

  const handleDisarm = usePersistCallback(() => {
    inlineConfirm.disarm();
  });

  if (hasPendingDraft) {
    return (
      <SharedTooltipTrigger label={labels.finishReview}>
        <span className="inline-flex shrink-0">
          <Button
            size="xs"
            variant={variant}
            disabled={busy}
            onClick={handleFinish}
            aria-label={labels.finishReview}
          >
            <MessageSquare aria-hidden className="size-3.5" />
            <span className="@max-[30rem]/pr-header:sr-only">{labels.finishReview}</span>
          </Button>
        </span>
      </SharedTooltipTrigger>
    );
  }

  if (state === 'approved') {
    return (
      <SharedTooltipTrigger label={labels.approved}>
        <Badge size="control" variant="success" role="img" aria-label={labels.approved}>
          <Check aria-hidden className="size-3.5" />
          <span className="@max-[30rem]/pr-header:hidden">{labels.approved}</span>
        </Badge>
      </SharedTooltipTrigger>
    );
  }

  const armed = inlineConfirm.isArmed('approve-review');
  const pending = submitting || busy;
  const label = pending ? labels.approving : armed ? labels.confirmApprove : labels.approve;

  return (
    <SharedTooltipTrigger label={label}>
      <span className="inline-flex shrink-0">
        <Button
          ref={inlineConfirm.getRef('approve-review')}
          size="xs"
          variant={variant}
          disabled={pending}
          aria-label={label}
          onClick={handleApproveClick}
          onBlur={handleDisarm}
        >
          <Check aria-hidden className="size-3.5" />
          <span
            className={cn('inline-grid', !armed && !pending && '@max-[30rem]/pr-header:hidden')}
          >
            <span aria-hidden className="invisible col-start-1 row-start-1">
              {labels.approve}
            </span>
            <span className="col-start-1 row-start-1">{label}</span>
          </span>
        </Button>
      </span>
    </SharedTooltipTrigger>
  );
});
