import { type MouseEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { SlidersHorizontal } from '../../icons';
import { cn } from '../../lib/cn';
import type { ParsedTodoItem } from '../work-activity/todo-write-parser';
import type {
  ConversationDetailsPanelLabels,
  ConversationDetailsPanelProps,
  DetailsRelatedConversation,
  DetailsResourceItem,
  DetailsSectionId,
  DetailsSubtaskItem,
  DetailsUsageSummary,
} from './conversation-details-types';
import type { HeaderMenuAnchorPoint } from './conversation-header-types';
import { DetailsRelationshipsSection } from './details-relationships-section';
import { DetailsResourcesSection } from './details-resources-section';
import { DetailsSectionMenu } from './details-section-menu';
import { DetailsTasksSection } from './details-tasks-section';
import { DetailsUsageRows } from './details-usage-rows';
import { DetailsWorkspaceSection } from './details-workspace-section';
import { ThreadDetailsCard } from './thread-details-card';
import { ThreadDetailsControl } from './thread-details-control';
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from './thread-details-styles';

export type {
  ConversationDetailsPanelLabels,
  ConversationDetailsPanelProps,
  DetailsRelatedConversation,
  DetailsResourceItem,
  DetailsSectionId,
  DetailsSubtaskItem,
  DetailsUsageSummary,
};

const EMPTY_SUBTASKS: readonly DetailsSubtaskItem[] = [];
const EMPTY_RELATED: readonly DetailsRelatedConversation[] = [];
const EMPTY_TODOS: readonly ParsedTodoItem[] = [];
const EMPTY_VISIBLE: Readonly<Partial<Record<DetailsSectionId, boolean>>> = {};

export const ConversationDetailsPanel = memo(function ConversationDetailsPanel(
  props: ConversationDetailsPanelProps,
) {
  const {
    cwd,
    mode = 'embedded',
    density = 'full',
    open = true,
    subtasks = EMPTY_SUBTASKS,
    relatedConversations = EMPTY_RELATED,
    todos = EMPTY_TODOS,
    visibleSections = EMPTY_VISIBLE,
    labels,
  } = props;
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const [sectionMenuAnchor, setSectionMenuAnchor] = useState<HeaderMenuAnchorPoint | null>(null);
  const show = (section: DetailsSectionId) => visibleSections[section] !== false;

  const handleCardContextMenuPoint = usePersistCallback((point: HeaderMenuAnchorPoint) => {
    if (!props.onToggleSection) {
      return;
    }
    setSectionMenuAnchor(point);
    setSectionMenuOpen(true);
  });

  const handleOpenMenuFromButton = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setSectionMenuAnchor({ x: rect.left, y: rect.bottom });
    setSectionMenuOpen(true);
  });

  return (
    <>
      <ThreadDetailsCard
        mode={mode}
        density={density}
        open={open}
        ariaLabel={labels.title}
        popoverHandle={props.popoverHandle}
        popoverAnchor={props.popoverAnchor}
        onOpenChange={props.onOpenChange}
        onContextMenuPoint={props.onToggleSection ? handleCardContextMenuPoint : undefined}
      >
        <div className="group/details-items">
          {show('workspace') ? (
            <DetailsWorkspaceSection
              cwd={cwd}
              labels={labels}
              onOpenInEditor={props.onOpenInEditor}
            />
          ) : null}
          {show('relationships') ? (
            <DetailsRelationshipsSection
              subtaskCount={props.subtaskCount}
              waitingSubtaskCount={props.waitingSubtaskCount}
              subtasks={subtasks}
              relatedConversations={relatedConversations}
              labels={labels}
              onOpenSubtasks={props.onOpenSubtasks}
              onOpenSubtask={props.onOpenSubtask}
              onNavigateConversation={props.onNavigateConversation}
              onOpenSideChat={props.onOpenSideChat}
            />
          ) : null}
          {show('tasks') ? (
            <DetailsTasksSection
              todos={todos}
              title={labels.tasks ?? 'Tasks'}
              allDoneLabel={labels.tasksAllDone ?? 'All done'}
              compact={density === 'compact'}
            />
          ) : null}
          <DetailsUsageRows
            usage={props.usage}
            showContext={show('context')}
            showLimits={show('limits')}
            labels={labels}
            onRefreshUsage={props.onRefreshUsage}
          />
          {show('resources') ? (
            <DetailsResourcesSection
              resources={props.resources}
              hasMoreResources={props.hasMoreResources}
              labels={labels}
              onOpenResource={props.onOpenResource}
              onLoadMoreResources={props.onLoadMoreResources}
            />
          ) : null}
          {props.onToggleSection ? (
            <div className="p-2 group-has-[[data-slot=thread-details-section]:not(:empty)]/details-items:hidden">
              <ThreadDetailsControl onClick={handleOpenMenuFromButton}>
                <SlidersHorizontal aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
                <span className={cn('ml-0.5', THREAD_DETAILS_PANEL_LABEL_CLASS)}>
                  {labels.chooseWhatToShow ?? 'Choose what to show'}
                </span>
              </ThreadDetailsControl>
            </div>
          ) : null}
        </div>
      </ThreadDetailsCard>
      {props.onToggleSection ? (
        <DetailsSectionMenu
          open={sectionMenuOpen}
          anchorPoint={sectionMenuAnchor}
          visibleSections={visibleSections}
          labels={labels}
          onOpenChange={setSectionMenuOpen}
          onToggleSection={props.onToggleSection}
          onResetSections={props.onResetSections}
        />
      ) : null}
    </>
  );
});
