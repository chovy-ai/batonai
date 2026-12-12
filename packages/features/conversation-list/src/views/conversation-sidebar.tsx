import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback } from '@batonai/ui';
import { ConversationSidebarShell } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IConversationListService } from '../conversation-list/conversation-list.interface';
import {
  buildJumpIndexMap,
  formatCompactRelativeTime,
  useSharedMinuteTick,
  useSharedSecondTick,
} from './conversation-sidebar-format';
import { useConversationSidebarLabels } from './conversation-sidebar-labels';
import { ConversationSidebarSections } from './conversation-sidebar-sections';

export interface ConversationSidebarProps {
  readonly showJumpHints?: boolean;
  readonly renameRequestId?: string;
  readonly onRenameRequestHandled?: () => void;
  readonly onOpenConversation: (conversationId: string) => void;
  readonly onOpenDraft: (draftId: string) => void;
}

export const ConversationSidebar = observer(function ConversationSidebar({
  showJumpHints = false,
  renameRequestId,
  onRenameRequestHandled,
  onOpenConversation,
  onOpenDraft,
}: ConversationSidebarProps) {
  const list = useService(IConversationListService);
  const locale = useLocale();
  const { t, shellLabels, rowLabels } = useConversationSidebarLabels();
  const { model } = list;

  const [deleteTargetId, setDeleteTargetId] = useState<string | undefined>(undefined);
  const hasRunning = model.conversations.some(
    (item) => item.status === 'running' && !item.archived,
  );
  const minuteNow = useSharedMinuteTick();
  const secondNow = useSharedSecondTick(hasRunning);

  const projectById = useMemo(
    () => new Map(model.projects.map((project) => [project.id, project])),
    [model.projects],
  );
  const projectOptions = useMemo(() => {
    const pinnedSet = new Set(model.pinnedProjectIds);
    return model.visibleProjects.map((project) => ({
      id: project.id,
      title: project.title,
      iconDataUrl: project.iconDataUrl,
      pinned: pinnedSet.has(project.id),
    }));
  }, [model.pinnedProjectIds, model.visibleProjects]);
  const jumpIndexById = useMemo(
    () => buildJumpIndexMap(model.visibleNavigationItems),
    [model.visibleNavigationItems],
  );
  const draftViews = useMemo(
    () =>
      model.drafts.map((draft) => {
        const project = draft.projectId ? projectById.get(draft.projectId) : undefined;
        const preview =
          draft.previewText ||
          (draft.attachmentCount
            ? t('draftAttachments', { count: draft.attachmentCount })
            : undefined);
        return {
          draftId: draft.draftId,
          projectTitle: project?.title,
          projectIconDataUrl: project?.iconDataUrl,
          preview,
          active: model.activeDraftId === draft.draftId,
          jumpIndex: jumpIndexById.get(draft.draftId),
        };
      }),
    [jumpIndexById, model.activeDraftId, model.drafts, projectById, t],
  );
  const searchResultItems = useMemo(
    () =>
      model.searchResults.map((result) => ({
        id: result.conversation.conversationId,
        title: result.conversation.title,
        projectTitle: result.projectTitle,
        projectIconDataUrl: result.projectIconDataUrl,
        matchLabel:
          result.matchField === 'preview'
            ? t('matchPreview')
            : result.matchField === 'cwd'
              ? t('matchCwd')
              : undefined,
        matchSnippet: result.matchSnippet,
        timestamp: formatCompactRelativeTime(
          result.conversation.lastTurnSentAt ?? result.conversation.updatedAt,
          minuteNow,
          locale,
        ),
        archived: result.conversation.archived,
        active: model.activeConversationId === result.conversation.conversationId,
      })),
    [locale, minuteNow, model.activeConversationId, model.searchResults, t],
  );

  const handleSelectConversation = usePersistCallback((conversationId: string) => {
    list.setActiveSelection({ conversationId });
    void list.markCompletionRead(conversationId);
    onOpenConversation(conversationId);
  });
  const handleSelectDraft = usePersistCallback((draftId: string) => {
    list.setActiveSelection({ draftId });
    onOpenDraft(draftId);
  });
  const handleDiscardDraft = usePersistCallback((draftId: string) => list.removeDraft(draftId));
  const handleNewConversation = usePersistCallback(() =>
    onOpenDraft(list.createDraft(model.selectedProjectIds[0]).draftId),
  );
  const handleNewInProject = usePersistCallback((sectionId: string) => {
    const projectId = sectionId.replace(/^project:/, '');
    onOpenDraft(list.createDraft(projectId === '__unassigned__' ? undefined : projectId).draftId);
  });
  const handleAddProject = usePersistCallback(() => void list.addProject());
  const handleSearchChange = usePersistCallback((query: string) => list.setSearchQuery(query));
  const handleSelectProjectFilter = usePersistCallback((id?: string, multi?: boolean) =>
    list.selectProjectFilter(id, Boolean(multi)),
  );
  const handleTogglePinProject = usePersistCallback((id: string) => list.togglePinProject(id));
  const handleDropFolderFiles = usePersistCallback((files: readonly File[]) => {
    for (const file of files) {
      const path = list.resolveDroppedFilePath(file);
      if (path) {
        void list.addProjectByPath(path);
      }
    }
  });
  const handleDeleteOpenChange = usePersistCallback((open: boolean) => {
    if (!open) {
      setDeleteTargetId(undefined);
    }
  });
  const handleConfirmDelete = usePersistCallback(() => {
    if (deleteTargetId) {
      const id = deleteTargetId;
      setDeleteTargetId(undefined);
      void list.remove(id);
    }
  });

  const deleteTarget = deleteTargetId
    ? model.conversations.find((item) => item.conversationId === deleteTargetId)
    : undefined;
  const deleteDialog = useMemo(
    () => ({
      open: deleteTargetId !== undefined,
      title: t('deleteTitle'),
      description: t('deleteDescription', { title: deleteTarget?.title.trim() || t('untitled') }),
      cancelLabel: t('cancel'),
      confirmLabel: t('confirmDelete'),
      onOpenChange: handleDeleteOpenChange,
      onConfirm: handleConfirmDelete,
    }),
    [deleteTarget?.title, deleteTargetId, t],
  );

  return (
    <ConversationSidebarShell
      searchQuery={model.searchQuery}
      projects={projectOptions}
      selectedProjectIds={model.selectedProjectIds}
      searchResults={searchResultItems}
      drafts={draftViews}
      showJumpHints={showJumpHints}
      deleteDialog={deleteDialog}
      labels={shellLabels}
      onSearchChange={handleSearchChange}
      onSelectSearchResult={handleSelectConversation}
      onSelectProjectFilter={handleSelectProjectFilter}
      onTogglePinProject={handleTogglePinProject}
      onAddProject={handleAddProject}
      onNewConversation={handleNewConversation}
      onSelectDraft={handleSelectDraft}
      onDiscardDraft={handleDiscardDraft}
      onDropFolderFiles={handleDropFolderFiles}
    >
      <ConversationSidebarSections
        rowLabels={rowLabels}
        minuteNow={minuteNow}
        secondNow={secondNow}
        jumpIndexById={jumpIndexById}
        showJumpHints={showJumpHints}
        renameRequestId={renameRequestId}
        onRenameRequestHandled={onRenameRequestHandled}
        onSelectConversation={handleSelectConversation}
        onNewInProject={handleNewInProject}
        onRequestDelete={setDeleteTargetId}
      />
    </ConversationSidebarShell>
  );
});
