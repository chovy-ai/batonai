import {
  memo,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  use,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { GitMerge, GitPullRequestArrow, GitPullRequestClosed } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import { PullRequestSpeedModeContext } from './pull-request-list-speed-context-value';
import type { PullRequestStatusKind } from './pull-request-presentation';

export type PullRequestSpeedActionKind = 'close' | 'merge' | 'ready' | 'reopen';

export interface PullRequestSpeedActionsLabels {
  readonly groupLabel: string;
  readonly close: string;
  readonly closeTooltip: string;
  readonly merge: string;
  readonly mergeTooltip: string;
  readonly ready: string;
  readonly readyTooltip: string;
  readonly reopen: string;
  readonly reopenTooltip: string;
}

export interface PullRequestSpeedActionsProps {
  readonly itemId: string;
  readonly number: number;
  readonly status: PullRequestStatusKind;
  readonly isDraft: boolean;
  readonly closing?: boolean;
  readonly sweeping?: boolean;
  readonly labels: PullRequestSpeedActionsLabels;
  readonly onAction: (action: PullRequestSpeedActionKind) => void;
  readonly onCloseSweepStart?: (event: PointerEvent) => void;
}

function resolveActions(
  status: PullRequestStatusKind,
  isDraft: boolean,
): readonly PullRequestSpeedActionKind[] {
  if (status === 'merged') {
    return [];
  }
  if (status === 'closed') {
    return ['reopen'];
  }
  return isDraft ? ['close', 'ready'] : ['close', 'merge'];
}

function resolveSpeedActionMeta(
  action: PullRequestSpeedActionKind,
  labels: PullRequestSpeedActionsLabels,
) {
  switch (action) {
    case 'close':
      return {
        icon: <GitPullRequestClosed aria-hidden className="size-3" />,
        text: labels.close,
        tooltip: labels.closeTooltip,
      };
    case 'merge':
      return {
        icon: <GitMerge aria-hidden className="size-3" />,
        text: labels.merge,
        tooltip: labels.mergeTooltip,
      };
    case 'ready':
      return {
        icon: <GitPullRequestArrow aria-hidden className="size-3" />,
        text: labels.ready,
        tooltip: labels.readyTooltip,
      };
    case 'reopen':
      return {
        icon: <GitPullRequestArrow aria-hidden className="size-3" />,
        text: labels.reopen,
        tooltip: labels.reopenTooltip,
      };
  }
}

export const PullRequestSpeedActions = memo(function PullRequestSpeedActions({
  number,
  status,
  isDraft,
  closing = false,
  sweeping = false,
  labels,
  onAction,
  onCloseSweepStart,
}: PullRequestSpeedActionsProps) {
  const speedMode = use(PullRequestSpeedModeContext);
  const actions = resolveActions(status, isDraft);
  const busy = closing || sweeping;

  const handleClosePointerDown = usePersistCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (!event.isPrimary || event.button !== 0 || !onCloseSweepStart) {
        return;
      }
      event.stopPropagation();
      onCloseSweepStart(event.nativeEvent);
    },
  );

  const handleActionClick = usePersistCallback((event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const action = event.currentTarget.dataset.action as PullRequestSpeedActionKind | undefined;
    if (action) {
      onAction(action);
    }
  });

  if (actions.length === 0) {
    return null;
  }

  return (
    <fieldset
      className="m-0 shrink-0 items-center gap-1 border-0 p-0 pr-3"
      style={{ display: speedMode || busy ? 'flex' : 'none' }}
      aria-label={labels.groupLabel}
      data-pull-request-action-pending={closing ? 'true' : 'false'}
    >
      {actions.map((action) => {
        const { icon, text, tooltip } = resolveSpeedActionMeta(action, labels);
        return (
          <SharedTooltipTrigger key={action} label={tooltip}>
            <Button
              variant={action === 'close' ? 'destructive-outline' : 'outline'}
              size="xs"
              disabled={busy}
              aria-label={`${text} #${number}`}
              data-action={action}
              onClick={handleActionClick}
              onPointerDown={action === 'close' ? handleClosePointerDown : undefined}
            >
              {busy ? <Spinner size="xs" /> : icon}
              <span>{text}</span>
            </Button>
          </SharedTooltipTrigger>
        );
      })}
    </fieldset>
  );
});
