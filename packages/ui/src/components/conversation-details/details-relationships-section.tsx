import { type MouseEvent, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Bot, CornerLeftUp, GitFork, MessagesSquare } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type {
  ConversationDetailsPanelLabels,
  DetailsRelatedConversation,
  DetailsSubtaskItem,
} from './conversation-details-types';
import { DetailsPreviousSubtasksGroup } from './details-previous-subtasks-group';
import { ThreadDetailsControl } from './thread-details-control';
import { ThreadDetailsSection } from './thread-details-section';
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from './thread-details-styles';

const FINISHED_STATUSES = new Set<DetailsSubtaskItem['status']>([
  'completed',
  'failed',
  'interrupted',
  'cancelled',
]);

export interface DetailsRelationshipsSectionProps {
  readonly subtaskCount: number;
  readonly waitingSubtaskCount: number;
  readonly subtasks: readonly DetailsSubtaskItem[];
  readonly relatedConversations: readonly DetailsRelatedConversation[];
  readonly labels: ConversationDetailsPanelLabels;
  readonly onOpenSubtasks: () => void;
  readonly onOpenSubtask?: (item: DetailsSubtaskItem) => void;
  readonly onNavigateConversation?: (conversationId: string) => void;
  readonly onOpenSideChat?: (conversationId: string, title: string) => void;
}

export const DetailsRelationshipsSection = memo(function DetailsRelationshipsSection(
  props: DetailsRelationshipsSectionProps,
) {
  const { subtaskCount, waitingSubtaskCount, subtasks, relatedConversations, labels } = props;

  const activeSubtasks = useMemo(
    () => subtasks.filter((item) => !FINISHED_STATUSES.has(item.status)),
    [subtasks],
  );
  const previousSubtasks = useMemo(
    () => subtasks.filter((item) => FINISHED_STATUSES.has(item.status)),
    [subtasks],
  );

  const handleRelatedClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const { conversationId, relation, title = '' } = event.currentTarget.dataset;
    if (!conversationId) {
      return;
    }
    if (relation === 'side' && props.onOpenSideChat) {
      props.onOpenSideChat(conversationId, title);
    } else {
      props.onNavigateConversation?.(conversationId);
    }
  });

  const handleSubtaskClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const found = subtasks.find((item) => item.taskId === event.currentTarget.dataset.taskId);
    if (found && props.onOpenSubtask) {
      props.onOpenSubtask(found);
    } else {
      props.onOpenSubtasks();
    }
  });

  if (relatedConversations.length === 0 && subtasks.length === 0 && subtaskCount === 0) {
    return null;
  }

  return (
    <ThreadDetailsSection
      headingId="conversation-details-relationships"
      title={labels.relationships ?? labels.subtasks}
      showHeading={false}
    >
      <div className="flex flex-col gap-0.5">
        {relatedConversations.map((rel) => {
          const Icon =
            rel.relation === 'parent'
              ? CornerLeftUp
              : rel.relation === 'side'
                ? MessagesSquare
                : GitFork;
          const hint =
            rel.relation === 'parent'
              ? (labels.parentConversation ?? 'Parent conversation')
              : rel.relation === 'side'
                ? (labels.sideConversation ?? 'Side chat')
                : (labels.forkConversation ?? 'Forked conversation');
          return (
            <SharedTooltipTrigger
              key={`${rel.relation}:${rel.id}`}
              label={`${rel.title} · ${hint}`}
              side="left"
            >
              <ThreadDetailsControl
                data-conversation-id={rel.id}
                data-relation={rel.relation}
                data-title={rel.title}
                onClick={handleRelatedClick}
              >
                <Icon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
                <span className={cn(THREAD_DETAILS_PANEL_LABEL_CLASS, 'min-w-0 flex-1 truncate')}>
                  {rel.title}
                </span>
              </ThreadDetailsControl>
            </SharedTooltipTrigger>
          );
        })}

        {activeSubtasks.map((task) => {
          const waiting =
            task.waiting || task.status === 'waiting_approval' || task.status === 'waiting_answer';
          return (
            <SharedTooltipTrigger
              key={task.taskId}
              label={task.targetName ? `${task.title} · ${task.targetName}` : task.title}
              side="left"
            >
              <ThreadDetailsControl data-task-id={task.taskId} onClick={handleSubtaskClick}>
                <Bot
                  aria-hidden
                  className={cn(
                    THREAD_DETAILS_PANEL_ICON_CLASS,
                    waiting ? 'text-warning' : 'text-primary',
                  )}
                />
                <span className={cn(THREAD_DETAILS_PANEL_LABEL_CLASS, 'min-w-0 flex-1 truncate')}>
                  {task.title}
                </span>
                {waiting ? (
                  <Badge variant="warning" size="sm">
                    {labels.waitingBadge ?? 'Waiting'}
                  </Badge>
                ) : null}
              </ThreadDetailsControl>
            </SharedTooltipTrigger>
          );
        })}

        <DetailsPreviousSubtasksGroup
          subtasks={previousSubtasks}
          labels={labels}
          onSubtaskClick={handleSubtaskClick}
        />

        {subtasks.length === 0 && subtaskCount > 0 ? (
          <ThreadDetailsControl onClick={props.onOpenSubtasks}>
            <Bot aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
            <span className={cn(THREAD_DETAILS_PANEL_LABEL_CLASS, 'min-w-0 flex-1 truncate')}>
              {labels.openSubtasks}
            </span>
            <Badge variant="secondary" size="sm">
              {subtaskCount}
            </Badge>
            {waitingSubtaskCount > 0 ? (
              <Badge variant="warning" size="sm">
                {waitingSubtaskCount}
              </Badge>
            ) : null}
          </ThreadDetailsControl>
        ) : null}
      </div>
    </ThreadDetailsSection>
  );
});
