import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  Check,
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
  TriangleAlert,
} from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type {
  PullRequestPrimaryActionKind,
  PullRequestPrimaryActionLabels,
  PullRequestPrimaryActionProps,
} from './pull-request-primary-action-types';
import { useInlineActionConfirm } from './use-inline-action-confirm';

export type {
  PullRequestPrimaryActionKind,
  PullRequestPrimaryActionLabels,
  PullRequestPrimaryActionProps,
};

function resolveConfirmedLabel(
  isAuto: boolean,
  isRunning: boolean,
  armed: boolean,
  labels: PullRequestPrimaryActionLabels,
): { readonly idleLabel: string; readonly text: string } {
  const idleLabel = isAuto ? labels.enableAutoMerge : labels.mergeLabel;
  if (isRunning) {
    return { idleLabel, text: isAuto ? labels.enablingAutoMerge : labels.mergingLabel };
  }
  if (armed) {
    return { idleLabel, text: isAuto ? labels.confirmAutoMerge : labels.confirmMerge };
  }
  return { idleLabel, text: idleLabel };
}

function renderStatusBadge(kind: 'merged' | 'closed', labels: PullRequestPrimaryActionLabels) {
  const isMerged = kind === 'merged';
  const Icon = isMerged ? GitMerge : GitPullRequestClosed;
  return (
    <Badge size="control" variant="outline">
      <span
        className={cn('flex items-center gap-1', isMerged ? 'text-pr-merged' : 'text-destructive')}
      >
        <Icon aria-hidden className="size-3.5" />
        <span>{isMerged ? labels.mergedLabel : labels.closedLabel}</span>
      </span>
    </Badge>
  );
}

export const PullRequestPrimaryAction = memo(function PullRequestPrimaryAction({
  pullRequestKey,
  primaryAction,
  mergeBlockedReason = null,
  pendingAction = null,
  labels,
  onReady,
  onMerge,
  onEnableAutoMerge,
  onResolveConflicts,
}: PullRequestPrimaryActionProps) {
  const inlineConfirm = useInlineActionConfirm(pullRequestKey);
  const actionPending = Boolean(pendingAction);

  const handleReady = usePersistCallback(() => {
    onReady?.();
  });

  const handleResolve = usePersistCallback(() => {
    onResolveConflicts?.();
  });

  const handleConfirmedPrimary = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (mergeBlockedReason) {
      return;
    }
    if (primaryAction === 'enable-auto-merge') {
      inlineConfirm.trigger('enable-auto-merge', event.currentTarget, () => onEnableAutoMerge?.());
    } else if (primaryAction === 'merge') {
      inlineConfirm.trigger('merge', event.currentTarget, () => onMerge?.());
    }
  });

  const handleDisarm = usePersistCallback(() => {
    inlineConfirm.disarm();
  });

  if (primaryAction === 'merged' || primaryAction === 'closed') {
    return renderStatusBadge(primaryAction, labels);
  }

  if (primaryAction === 'resolve') {
    return (
      <SharedTooltipTrigger label={labels.resolveConflicts}>
        <span className="inline-flex shrink-0">
          <Button
            size="xs"
            variant="destructive-outline"
            disabled={actionPending || !onResolveConflicts}
            onClick={handleResolve}
            aria-label={labels.resolveConflicts}
          >
            <TriangleAlert aria-hidden className="size-3.5" />
            <span className="@max-[30rem]/pr-header:hidden">{labels.resolveConflicts}</span>
          </Button>
        </span>
      </SharedTooltipTrigger>
    );
  }

  if (primaryAction === 'ready') {
    return (
      <SharedTooltipTrigger label={labels.readyForReview}>
        <span className="inline-flex shrink-0">
          <Button
            size="xs"
            variant="default"
            disabled={actionPending}
            onClick={handleReady}
            aria-label={labels.readyForReview}
          >
            <GitPullRequestArrow aria-hidden className="size-3.5" />
            <span className="@max-[30rem]/pr-header:hidden">{labels.readyForReview}</span>
          </Button>
        </span>
      </SharedTooltipTrigger>
    );
  }

  if (primaryAction === 'auto-merge-armed') {
    return (
      <SharedTooltipTrigger label={labels.autoMergeArmedTooltip}>
        <Badge size="control" variant="info" role="img" aria-label={labels.autoMergeArmed}>
          <GitMerge aria-hidden className="size-3.5" />
          <span className="@max-[30rem]/pr-header:hidden">{labels.autoMergeArmed}</span>
        </Badge>
      </SharedTooltipTrigger>
    );
  }

  if (primaryAction !== 'enable-auto-merge' && primaryAction !== 'merge') {
    return null;
  }

  const isAuto = primaryAction === 'enable-auto-merge';
  const actionKey = isAuto ? 'enable-auto-merge' : 'merge';
  const armed = inlineConfirm.isArmed(actionKey);
  const isRunning = pendingAction === (isAuto ? 'set_auto_merge' : 'merge');
  const { idleLabel, text } = resolveConfirmedLabel(isAuto, isRunning, armed, labels);
  const Icon = armed ? Check : GitMerge;

  return (
    <SharedTooltipTrigger label={mergeBlockedReason ?? text}>
      <span className="inline-flex shrink-0">
        <Button
          ref={inlineConfirm.getRef(actionKey)}
          size="xs"
          variant="default"
          disabled={actionPending}
          aria-disabled={mergeBlockedReason !== null || undefined}
          aria-label={text}
          onClick={handleConfirmedPrimary}
          onBlur={handleDisarm}
        >
          <Icon aria-hidden className="size-3.5" />
          <span
            className={cn('inline-grid', !armed && !isRunning && '@max-[30rem]/pr-header:hidden')}
          >
            <span aria-hidden className="invisible col-start-1 row-start-1">
              {idleLabel}
            </span>
            <span className="col-start-1 row-start-1">{text}</span>
          </span>
        </Button>
      </span>
    </SharedTooltipTrigger>
  );
});
