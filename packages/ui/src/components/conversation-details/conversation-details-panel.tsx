import { memo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, Folder } from '../../icons';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ANCHORED_COPY_TOAST_TIMEOUT_MS } from '../toast/anchored-copy-toast';
import { anchoredToastManager } from '../toast/toast-store';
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
import { ThreadDetailsCard } from './thread-details-card';
import { ThreadDetailsControl } from './thread-details-control';
import { ThreadDetailsSection } from './thread-details-section';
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
    open = true,
    subtasks = EMPTY_SUBTASKS,
    relatedConversations = EMPTY_RELATED,
    todos = EMPTY_TODOS,
    visibleSections = EMPTY_VISIBLE,
    labels,
  } = props;
  const cwdButtonRef = useRef<HTMLButtonElement>(null);
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const [sectionMenuAnchor, setSectionMenuAnchor] = useState<HeaderMenuAnchorPoint | null>(null);
  const show = (section: DetailsSectionId) => visibleSections[section] !== false;

  const handleCopyCwd = usePersistCallback(() => {
    if (!cwd) {
      return;
    }
    void navigator.clipboard?.writeText(cwd).then(() => {
      anchoredToastManager.add({
        title: labels.copiedPath ?? 'Copied path',
        type: 'success',
        timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
        positionerProps: cwdButtonRef.current ? { anchor: cwdButtonRef.current } : undefined,
      });
    });
  });

  const handleOpenInEditor = usePersistCallback(() => {
    if (cwd) {
      props.onOpenInEditor?.(cwd);
    }
  });

  const handleCardContextMenuPoint = usePersistCallback((point: HeaderMenuAnchorPoint) => {
    if (!props.onToggleSection) {
      return;
    }
    setSectionMenuAnchor(point);
    setSectionMenuOpen(true);
  });

  return (
    <>
      <ThreadDetailsCard
        mode={mode}
        open={open}
        ariaLabel={labels.title}
        popoverHandle={props.popoverHandle}
        popoverAnchor={props.popoverAnchor}
        onOpenChange={props.onOpenChange}
        onContextMenuPoint={props.onToggleSection ? handleCardContextMenuPoint : undefined}
      >
        {show('workspace') ? (
          <ThreadDetailsSection
            headingId="conversation-details-workspace"
            title={labels.workingDirectory}
            showHeading={false}
          >
            <div className="flex flex-col gap-0.5">
              <SharedTooltipTrigger
                label={
                  cwd ? `${cwd} · ${labels.copyPath ?? 'Click to copy'}` : labels.workingDirectory
                }
                side="left"
              >
                <ThreadDetailsControl ref={cwdButtonRef} disabled={!cwd} onClick={handleCopyCwd}>
                  <Folder aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
                  <span className="min-w-0 flex-1 font-mono text-xs">
                    <MiddleTruncate value={cwd || '—'} showTitle={false} variant="cap-aligned" />
                  </span>
                </ThreadDetailsControl>
              </SharedTooltipTrigger>
              {cwd && props.onOpenInEditor ? (
                <ThreadDetailsControl onClick={handleOpenInEditor}>
                  <ExternalLink aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
                  <span className={THREAD_DETAILS_PANEL_LABEL_CLASS}>
                    {labels.openInEditor ?? 'Open in Cursor'}
                  </span>
                </ThreadDetailsControl>
              ) : null}
            </div>
          </ThreadDetailsSection>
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
      </ThreadDetailsCard>
      {props.onToggleSection ? (
        <DetailsSectionMenu
          open={sectionMenuOpen}
          anchorPoint={sectionMenuAnchor}
          visibleSections={visibleSections}
          labels={labels}
          onOpenChange={setSectionMenuOpen}
          onToggleSection={props.onToggleSection}
        />
      ) : null}
    </>
  );
});
