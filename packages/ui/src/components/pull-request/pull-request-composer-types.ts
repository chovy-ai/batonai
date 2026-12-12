import type { PullRequestPendingCommentView } from './pull-request-composer-review-form';

export type PullRequestReviewEventKind = 'approve' | 'request_changes' | 'comment';

export interface PullRequestComposerBarLabels {
  readonly commentMode: string;
  readonly reviewMode: string;
  readonly reviewModeWithCount?: (count: number) => string;
  readonly commentPlaceholder: string;
  readonly reviewPlaceholder: string;
  readonly reviewPlaceholderOptional?: string;
  readonly submitComment: string;
  readonly posting?: string;
  readonly submitReview: string;
  readonly submitting?: string;
  readonly approve: string;
  readonly requestChanges: string;
  readonly commentOnly: string;
  readonly verdictAriaLabel?: string;
  readonly closeWithComment?: string;
  readonly confirmClose?: string;
  readonly closing?: string;
  readonly reopenWithComment?: string;
  readonly reopening?: string;
  readonly discardPending?: string;
  readonly removePendingAria?: string;
  readonly closeComposer?: string;
  readonly triggerAriaLabel?: string;
  readonly modeAriaLabel?: string;
  readonly pendingCountLabel?: string;
}

export interface PullRequestComposerBarProps {
  readonly scopeKey?: string;
  readonly commentBody: string;
  readonly reviewBody: string;
  readonly reviewEvent: PullRequestReviewEventKind;
  readonly pendingCommentCount: number;
  readonly pendingComments?: readonly PullRequestPendingCommentView[];
  readonly followUpAction?: 'close' | 'reopen' | null;
  readonly submittingAction?: 'comment' | 'close' | 'reopen' | null;
  readonly openReviewRequest?: number;
  readonly defaultOpen?: boolean;
  readonly busy?: boolean;
  readonly labels: PullRequestComposerBarLabels;
  readonly onCommentBodyChange: (body: string) => void;
  readonly onReviewBodyChange: (body: string) => void;
  readonly onReviewEventChange: (event: PullRequestReviewEventKind) => void;
  readonly onRemovePendingComment?: (id: string) => void;
  readonly onClearPendingComments?: () => void;
  readonly onSubmitComment: () => unknown;
  readonly onCommentAction?: (action: 'close' | 'reopen') => unknown;
  readonly onSubmitReview: () => unknown;
}

export function formatReviewToggleLabel(
  labels: PullRequestComposerBarLabels,
  pendingCount: number,
): string {
  if (pendingCount <= 0) {
    return labels.reviewMode;
  }
  return labels.reviewModeWithCount?.(pendingCount) ?? `${labels.reviewMode} (${pendingCount})`;
}

export function formatTriggerAriaLabel(
  labels: PullRequestComposerBarLabels,
  pendingCount: number,
): string {
  const base = labels.triggerAriaLabel ?? labels.commentMode;
  if (pendingCount > 0 && !base.includes(String(pendingCount))) {
    return `${base}, ${pendingCount}`;
  }
  return base;
}
