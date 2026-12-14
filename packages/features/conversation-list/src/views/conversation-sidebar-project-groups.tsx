import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  ConversationSidebarGroup,
  type ConversationSidebarGroupProps,
  type ConversationSidebarRowLabels,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationListService } from '../conversation-list/contract/conversation-list.interface';
import { useConversationSidebarLabels } from './conversation-sidebar-labels';
import { ConversationSidebarRows } from './conversation-sidebar-rows';

type DropZoneKind = NonNullable<ConversationSidebarGroupProps['dropZone']>;

export interface ConversationSidebarProjectGroupsProps {
  readonly rowLabels: ConversationSidebarRowLabels;
  readonly minuteNow: number;
  readonly secondNow: number;
  readonly jumpIndexById: ReadonlyMap<string, number>;
  readonly showJumpHints: boolean;
  readonly renameRequestId?: string;
  readonly onRenameRequestHandled?: () => void;
  readonly onSelectConversation: (conversationId: string) => void;
  readonly onNewInProject: (sectionId: string) => void;
  readonly onRequestDelete: (conversationId: string) => void;
  readonly onDropConversation: (conversationId: string, zone: DropZoneKind) => void;
}

export const ConversationSidebarProjectGroups = observer(function ConversationSidebarProjectGroups({
  rowLabels,
  minuteNow,
  secondNow,
  jumpIndexById,
  showJumpHints,
  renameRequestId,
  onRenameRequestHandled,
  onSelectConversation,
  onNewInProject,
  onRequestDelete,
  onDropConversation,
}: ConversationSidebarProjectGroupsProps) {
  const list = useService(IConversationListService);
  const { t, folderMenuLabels, folderStatusLabels } = useConversationSidebarLabels();
  const { model } = list;

  const projectById = useMemo(
    () => new Map(model.projects.map((project) => [project.id, project])),
    [model.projects],
  );

  const handleToggleSection = usePersistCallback((id: string) => list.toggleSection(id));
  const handleShowMore = usePersistCallback((id: string) =>
    list.showMoreInProject(id.replace(/^project:/, '')),
  );
  const handleShowLess = usePersistCallback((id: string) =>
    list.showLessInProject(id.replace(/^project:/, '')),
  );
  const handleFilterProject = usePersistCallback((sectionId: string) => {
    const projectId = sectionId.replace(/^project:/, '');
    if (projectId !== '__unassigned__') {
      list.selectProjectFilter(projectId, false);
    }
  });
  const handleTogglePinProject = usePersistCallback((sectionId: string) => {
    const projectId = sectionId.replace(/^project:/, '');
    if (projectId !== '__unassigned__') {
      list.togglePinProject(projectId);
    }
  });
  const handleOpenProjectInEditor = usePersistCallback((sectionId: string) => {
    const projectId = sectionId.replace(/^project:/, '');
    const project = projectById.get(projectId);
    if (project?.path) {
      void list.openProjectInEditor(project.path);
    }
  });
  const handleHideProject = usePersistCallback((sectionId: string) => {
    const projectId = sectionId.replace(/^project:/, '');
    if (projectId !== '__unassigned__') {
      list.hideProject(projectId);
    }
  });

  return (
    <>
      {model.projectGroups.map((group, index) => (
        <ConversationSidebarGroup
          key={group.project.id}
          id={`project:${group.project.id}`}
          label={group.project.title}
          count={group.totalCount}
          expanded={model.expandedSections[`project:${group.project.id}`] ?? true}
          showFolderIcon
          projectIconDataUrl={group.project.iconDataUrl}
          folderStatusDot={group.statusDot}
          folderStatusLabel={group.statusDot ? folderStatusLabels[group.statusDot] : undefined}
          pinnedProject={group.pinned}
          hiddenCount={group.hiddenCount}
          showMoreLabel={t('showMore', { count: group.hiddenCount })}
          showLessLabel={t('showLess')}
          canShowLess={group.canShowLess}
          addLabel={t('newInProject')}
          folderMenuLabels={folderMenuLabels}
          dropZone="active"
          dropBoundaryLabel={index === 0 ? t('activeSection') : group.project.title}
          dropActionBadgeLabel={t('dropActiveAction')}
          onToggle={handleToggleSection}
          onAdd={onNewInProject}
          onShowMore={handleShowMore}
          onShowLess={handleShowLess}
          onFilterProject={handleFilterProject}
          onTogglePinProject={handleTogglePinProject}
          onOpenInEditor={group.project.path ? handleOpenProjectInEditor : undefined}
          onHideProject={group.project.id !== '__unassigned__' ? handleHideProject : undefined}
          onDropConversation={onDropConversation}
        >
          <ConversationSidebarRows
            items={group.conversations}
            inFolder
            rowLabels={rowLabels}
            minuteNow={minuteNow}
            secondNow={secondNow}
            jumpIndexById={jumpIndexById}
            showJumpHints={showJumpHints}
            renameRequestId={renameRequestId}
            onRenameRequestHandled={onRenameRequestHandled}
            onSelectConversation={onSelectConversation}
            onRequestDelete={onRequestDelete}
          />
        </ConversationSidebarGroup>
      ))}
    </>
  );
});
