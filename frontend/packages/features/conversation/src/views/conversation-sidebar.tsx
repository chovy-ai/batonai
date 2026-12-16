import { useService } from '@batonai/bedrock/di/react';
import { formatShortcut, useLocale, usePersistCallback } from '@batonai/ui';
import { ConversationSidebarShell } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IConversationService } from '../conversation';
import {
  buildDraftViews,
  buildJumpIndexMap,
  buildProjectOptions,
  buildSearchResultItems,
  pushRecentSearchQuery,
  useSharedMinuteTick,
  useSharedSecondTick,
} from './conversation-sidebar-format';
import { useConversationSidebarLabels } from './conversation-sidebar-labels';
import { ConversationSidebarSections } from './conversation-sidebar-sections';

export interface ConversationSidebarProps {
  readonly environmentLabel?: string;
  readonly showJumpHints?: boolean;
  readonly confirmDelete?: boolean;
  readonly renameRequestId?: string;
  readonly onRenameRequestHandled?: () => void;
  readonly onOpenConversation: (conversationId: string) => void;
  readonly onOpenDraft: (draftId: string) => void;
  readonly onActiveTargetRemoved?: () => void;
}

export const ConversationSidebar = observer(function ConversationSidebar(
  props: ConversationSidebarProps,
) {
  const showJumpHints = props.showJumpHints ?? false;
  const confirmDelete = props.confirmDelete ?? true;
  const list = useService(IConversationService).list;
  const locale = useLocale();
  const { t, shellLabels, rowLabels } = useConversationSidebarLabels();
  const { model } = list;

  const [deleteTargetId, setDeleteTargetId] = useState<string | undefined>(undefined);
  const [recentSearchQueries, setRecentSearchQueries] = useState<readonly string[]>([]);
  const hasRunning = model.conversations.some(
    (item) => item.status === 'running' && !item.archived,
  );
  const minuteNow = useSharedMinuteTick();
  const secondNow = useSharedSecondTick(hasRunning);

  const projectById = useMemo(
    () => new Map(model.projects.map((project) => [project.id, project])),
    [model.projects],
  );
  const projectOptions = useMemo(
    () => buildProjectOptions(model.visibleProjects, model.pinnedProjectIds),
    [model.pinnedProjectIds, model.visibleProjects],
  );
  const jumpIndexById = useMemo(
    () => buildJumpIndexMap(model.visibleNavigationItems),
    [model.visibleNavigationItems],
  );
  const draftViews = useMemo(
    () =>
      buildDraftViews(model.drafts, projectById, model.activeDraftId, jumpIndexById, (count) =>
        t('draftAttachments', { count }),
      ),
    [jumpIndexById, model.activeDraftId, model.drafts, projectById, t],
  );
  const searchResultItems = useMemo(
    () =>
      buildSearchResultItems(model.searchResults, model.activeConversationId, minuteNow, locale, {
        matchPreview: t('matchPreview'),
        matchCwd: t('matchCwd'),
      }),
    [locale, minuteNow, model.activeConversationId, model.searchResults, t],
  );
  const handleSelectConversation = usePersistCallback((conversationId: string) => {
    list.setActiveSelection({ conversationId });
    void list.markCompletionRead(conversationId);
    props.onOpenConversation(conversationId);
  });
  const handleSelectSearchResult = usePersistCallback((conversationId: string) => {
    setRecentSearchQueries((prev) => pushRecentSearchQuery(prev, model.searchQuery));
    handleSelectConversation(conversationId);
  });
  const handleClearSearchHistory = usePersistCallback(() => setRecentSearchQueries([]));
  const handleSelectDraft = usePersistCallback((draftId: string) => {
    list.setActiveSelection({ draftId });
    props.onOpenDraft(draftId);
  });
  const handleDiscardDraft = usePersistCallback((draftId: string) => {
    const wasActive = model.activeDraftId === draftId;
    list.removeDraft(draftId);
    if (wasActive) {
      props.onActiveTargetRemoved?.();
    }
  });
  const handleNewConversation = usePersistCallback(() =>
    props.onOpenDraft(list.createDraft(model.selectedProjectIds[0]).draftId),
  );
  const handleNewInProject = usePersistCallback((sectionId: string) => {
    const projectId = sectionId.replace(/^project:/, '');
    props.onOpenDraft(
      list.createDraft(projectId === '__unassigned__' ? undefined : projectId).draftId,
    );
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
  const performDelete = (id: string) => {
    const wasActive = model.activeConversationId === id;
    void list.remove(id).then(() => {
      if (wasActive) {
        props.onActiveTargetRemoved?.();
      }
    });
  };
  const handleRequestDelete = usePersistCallback((id: string) =>
    confirmDelete ? setDeleteTargetId(id) : performDelete(id),
  );
  const handleConfirmDelete = usePersistCallback(() => {
    if (!deleteTargetId) {
      return;
    }
    const id = deleteTargetId;
    setDeleteTargetId(undefined);
    performDelete(id);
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
  const newConversationShortcutLabel = useMemo(() => formatShortcut(['Mod', 'n']), []);

  return (
    <ConversationSidebarShell
      searchQuery={model.searchQuery}
      recentSearchQueries={recentSearchQueries}
      projects={projectOptions}
      selectedProjectIds={model.selectedProjectIds}
      newConversationShortcutLabel={newConversationShortcutLabel}
      searchResults={searchResultItems}
      drafts={draftViews}
      showJumpHints={showJumpHints}
      deleteDialog={deleteDialog}
      labels={shellLabels}
      onSearchChange={handleSearchChange}
      onClearSearchHistory={handleClearSearchHistory}
      onSelectSearchResult={handleSelectSearchResult}
      onSelectProjectFilter={handleSelectProjectFilter}
      onTogglePinProject={handleTogglePinProject}
      onAddProject={handleAddProject}
      onNewConversation={handleNewConversation}
      onSelectDraft={handleSelectDraft}
      onDiscardDraft={handleDiscardDraft}
      onDropFolderFiles={projectOptions.length > 0 ? handleDropFolderFiles : undefined}
    >
      <ConversationSidebarSections
        rowLabels={rowLabels}
        environmentLabel={props.environmentLabel}
        minuteNow={minuteNow}
        secondNow={secondNow}
        jumpIndexById={jumpIndexById}
        showJumpHints={showJumpHints}
        renameRequestId={props.renameRequestId}
        onRenameRequestHandled={props.onRenameRequestHandled}
        onSelectConversation={handleSelectConversation}
        onNewInProject={handleNewInProject}
        onRequestDelete={handleRequestDelete}
      />
    </ConversationSidebarShell>
  );
});
