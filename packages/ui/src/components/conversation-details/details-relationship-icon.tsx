import { memo } from 'react';
import { Bot, CornerLeftUp, GitFork, MessagesSquare } from '../../icons';
import { cn } from '../../lib/cn';
import type { DetailsSubtaskItem } from './conversation-details-types';
import { resolveSubtaskStatusDotClass } from './details-relationships-helpers';
import { THREAD_DETAILS_PANEL_ICON_CLASS } from './thread-details-styles';

export type DetailsRelationshipIconKind = 'parent' | 'fork' | 'side' | 'subtask';

export interface DetailsRelationshipIconProps {
  readonly kind: DetailsRelationshipIconKind;
  readonly status?: DetailsSubtaskItem['status'] | null;
  readonly waiting?: boolean;
}

export const DetailsRelationshipIcon = memo(function DetailsRelationshipIcon({
  kind,
  status = null,
  waiting = false,
}: DetailsRelationshipIconProps) {
  const Icon =
    kind === 'parent'
      ? CornerLeftUp
      : kind === 'fork'
        ? GitFork
        : kind === 'side'
          ? MessagesSquare
          : Bot;

  return (
    <span className="relative inline-flex size-4 shrink-0 items-center justify-center">
      <Icon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
      {status !== null || waiting ? (
        <span
          aria-hidden
          className={cn(
            'absolute -right-1 -bottom-1 size-2 rounded-full border-2 border-card',
            resolveSubtaskStatusDotClass(status, waiting),
          )}
        />
      ) : null}
    </span>
  );
});
