import { type MouseEvent, memo } from 'react';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type {
  ConversationDetailsPanelLabels,
  DetailsSubtaskItem,
} from './conversation-details-types';
import { DetailsRelationshipIcon } from './details-relationship-icon';
import { isSubtaskWaiting, resolveSubtaskStatusLabel } from './details-relationships-helpers';
import { ThreadDetailsControl } from './thread-details-control';
import { THREAD_DETAILS_PANEL_LABEL_CLASS } from './thread-details-styles';

export interface DetailsSubtaskRowProps {
  readonly task: DetailsSubtaskItem;
  readonly labels: ConversationDetailsPanelLabels;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const DetailsSubtaskRow = memo(function DetailsSubtaskRow({
  task,
  labels,
  onClick,
}: DetailsSubtaskRowProps) {
  const waiting = isSubtaskWaiting(task);
  const failed = task.status === 'failed';
  const statusText = resolveSubtaskStatusLabel(task.status, labels, waiting);

  return (
    <SharedTooltipTrigger
      label={task.targetName ? `${task.title} · ${task.targetName}` : task.title}
      side="left"
    >
      <ThreadDetailsControl data-task-id={task.taskId} onClick={onClick}>
        <DetailsRelationshipIcon kind="subtask" status={task.status} waiting={waiting} />
        <span
          className={cn(
            THREAD_DETAILS_PANEL_LABEL_CLASS,
            'min-w-0 flex-1 truncate text-foreground/85',
          )}
        >
          {task.title}
        </span>
        <span
          className={cn(
            'shrink-0 text-2xs tabular-nums',
            failed
              ? 'text-destructive'
              : waiting
                ? 'font-medium text-warning-foreground'
                : 'text-muted-foreground',
          )}
        >
          {!failed && !waiting && task.elapsedLabel ? task.elapsedLabel : statusText}
        </span>
      </ThreadDetailsControl>
    </SharedTooltipTrigger>
  );
});
