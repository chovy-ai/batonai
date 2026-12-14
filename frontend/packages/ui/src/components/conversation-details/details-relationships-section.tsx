import { type MouseEvent, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Bot, PanelRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type {
  ConversationDetailsPanelLabels,
  DetailsRelatedConversation,
  DetailsSubtaskItem,
} from './conversation-details-types';
import { DetailsPreviousSubtasksGroup } from './details-previous-subtasks-group';
import { DetailsRelatedRow } from './details-related-row';
import { FINISHED_SUBTASK_STATUSES } from './details-relationships-helpers';
import { DetailsSubtaskRow } from './details-subtask-row';
import { ThreadDetailsControl } from './thread-details-control';
import { ThreadDetailsSection } from './thread-details-section';
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from './thread-details-styles';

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

  const lineageRelations = useMemo(
    () => relatedConversations.filter((rel) => rel.relation !== 'side'),
    [relatedConversations],
  );
  const sideChats = useMemo(
    () => relatedConversations.filter((rel) => rel.relation === 'side'),
    [relatedConversations],
  );
  const activeSubtasks = useMemo(
    () => subtasks.filter((item) => !FINISHED_SUBTASK_STATUSES.has(item.status)),
    [subtasks],
  );
  const previousSubtasks = useMemo(
    () => subtasks.filter((item) => FINISHED_SUBTASK_STATUSES.has(item.status)),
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

  const hasLineage = lineageRelations.length > 0 || subtasks.length > 0 || subtaskCount > 0;
  const hasSideChats = sideChats.length > 0;

  if (!hasLineage && !hasSideChats) {
    return null;
  }

  const runningCount = activeSubtasks.filter((item) => item.status === 'running').length;
  const baseTitle = labels.relationships ?? labels.subtasks;
  const lineageTitle =
    runningCount > 0
      ? `${baseTitle} · ${labels.runningCount?.replace('{count}', String(runningCount)) ?? `${runningCount} running`}`
      : baseTitle;
  const showLineageHeading =
    lineageRelations.length > 0 ||
    activeSubtasks.length > 0 ||
    (subtasks.length === 0 && subtaskCount > 0);

  return (
    <>
      {hasLineage ? (
        <ThreadDetailsSection
          headingId="conversation-details-relationships"
          title={lineageTitle}
          showHeading={showLineageHeading}
          data-thread-relationships-panel=""
          actions={
            subtasks.length > 0 ? (
              <SharedTooltipTrigger label={labels.openSubtasks} side="left">
                <ThreadDetailsControl
                  part="icon"
                  aria-label={labels.openSubtasks}
                  onClick={props.onOpenSubtasks}
                >
                  <PanelRight aria-hidden className="size-3.5" />
                </ThreadDetailsControl>
              </SharedTooltipTrigger>
            ) : null
          }
        >
          <div className="flex flex-col">
            {lineageRelations.map((rel) => (
              <DetailsRelatedRow
                key={`${rel.relation}:${rel.id}`}
                item={rel}
                hint={
                  rel.relation === 'parent'
                    ? (labels.parentConversation ?? 'Parent conversation')
                    : (labels.forkConversation ?? 'Forked conversation')
                }
                onClick={handleRelatedClick}
              />
            ))}

            {activeSubtasks.map((task) => (
              <DetailsSubtaskRow
                key={task.taskId}
                task={task}
                labels={labels}
                onClick={handleSubtaskClick}
              />
            ))}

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
      ) : null}

      {hasSideChats ? (
        <ThreadDetailsSection
          headingId="conversation-details-side-chats"
          title={labels.sideChats ?? labels.sideConversation ?? 'Side chats'}
          data-thread-side-chats-panel=""
        >
          <div className="flex flex-col">
            {sideChats.map((rel) => (
              <DetailsRelatedRow
                key={`side:${rel.id}`}
                item={rel}
                hint={labels.sideConversation ?? 'Side chat'}
                onClick={handleRelatedClick}
              />
            ))}
          </div>
        </ThreadDetailsSection>
      ) : null}
    </>
  );
});
