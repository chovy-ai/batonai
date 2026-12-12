import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationSidebarGroup,
  ConversationSidebarRow,
  ConversationSidebarShell,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationListService } from '../conversation-list/conversation-list.interface';
import { conversationListMessages } from './conversation-list-i18n';
import { ConversationSidebarRows } from './conversation-sidebar-rows';

export interface ConversationSidebarProps {
  readonly onOpenConversation: (conversationId: string) => void;
  readonly onOpenDraft: (draftId: string) => void;
}

export const ConversationSidebar = observer(function ConversationSidebar({
  onOpenConversation,
  onOpenDraft,
}: ConversationSidebarProps) {
  const list = useService(IConversationListService);
  const t = useTranslator(conversationListMessages);
  const { model } = list;

  const shellLabels = useMemo(
    () => ({
      newConversation: t('newConversation'),
      addProject: t('addProject'),
      searchPlaceholder: t('searchPlaceholder'),
      clearSearch: t('clearSearch'),
      filterProjects: t('filterProjects'),
      allProjects: t('allProjects'),
    }),
    [t],
  );
  const rowLabels = useMemo(
    () => ({
      actions: t('actions'),
      pin: t('pin'),
      unpin: t('unpin'),
      rename: t('rename'),
      archive: t('archive'),
      restore: t('restore'),
      remove: t('remove'),
      untitled: t('untitled'),
    }),
    [t],
  );
  const projectOptions = useMemo(
    () => model.projects.map((p) => ({ id: p.id, title: p.title })),
    [model.projects],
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
  const handleNewConversation = usePersistCallback(() => {
    onOpenDraft(list.createDraft(model.selectedProjectId).draftId);
  });
  const handleNewInProject = usePersistCallback((sectionId: string) => {
    const projectId = sectionId.replace(/^project:/, '');
    onOpenDraft(list.createDraft(projectId === '__unassigned__' ? undefined : projectId).draftId);
  });
  const handleAddProject = usePersistCallback(() => void list.addProject());
  const handleSearchChange = usePersistCallback((q: string) => list.setSearchQuery(q));
  const handleSelectProjectFilter = usePersistCallback((id?: string) =>
    list.selectProjectFilter(id),
  );
  const handleToggleSection = usePersistCallback((id: string) => list.toggleSection(id));
  const handleShowMore = usePersistCallback((id: string) =>
    list.showMoreInProject(id.replace(/^project:/, '')),
  );
  const handleRemoveDraft = usePersistCallback((draftId: string) => list.removeDraft(draftId));
  const isEmpty =
    model.drafts.length === 0 &&
    model.pinnedConversations.length === 0 &&
    model.runningConversations.length === 0 &&
    model.projectGroups.length === 0;

  return (
    <ConversationSidebarShell
      searchQuery={model.searchQuery}
      projects={projectOptions}
      selectedProjectId={model.selectedProjectId}
      labels={shellLabels}
      onSearchChange={handleSearchChange}
      onSelectProjectFilter={handleSelectProjectFilter}
      onAddProject={handleAddProject}
      onNewConversation={handleNewConversation}
    >
      {model.drafts.length > 0 ? (
        <ConversationSidebarGroup
          id="drafts"
          label={t('draftsSection')}
          count={model.drafts.length}
          expanded={model.expandedSections.drafts ?? true}
          onToggle={handleToggleSection}
        >
          {model.drafts.map((draft) => (
            <ConversationSidebarRow
              key={draft.draftId}
              id={draft.draftId}
              title={draft.title}
              status="ready"
              active={model.activeDraftId === draft.draftId}
              isDraft
              labels={rowLabels}
              onSelect={handleSelectDraft}
              onRemove={handleRemoveDraft}
            />
          ))}
        </ConversationSidebarGroup>
      ) : null}
      {model.pinnedConversations.length > 0 ? (
        <ConversationSidebarGroup
          id="pinned"
          label={t('pinnedSection')}
          count={model.pinnedConversations.length}
          expanded={model.expandedSections.pinned ?? true}
          onToggle={handleToggleSection}
        >
          <ConversationSidebarRows
            items={model.pinnedConversations}
            rowLabels={rowLabels}
            onSelectConversation={handleSelectConversation}
          />
        </ConversationSidebarGroup>
      ) : null}
      {model.runningConversations.length > 0 ? (
        <ConversationSidebarGroup
          id="working"
          label={t('runningSection')}
          count={model.runningConversations.length}
          expanded={model.expandedSections.working ?? true}
          onToggle={handleToggleSection}
        >
          <ConversationSidebarRows
            items={model.runningConversations}
            rowLabels={rowLabels}
            onSelectConversation={handleSelectConversation}
          />
        </ConversationSidebarGroup>
      ) : null}
      {model.projectGroups.map((group) => (
        <ConversationSidebarGroup
          key={group.project.id}
          id={`project:${group.project.id}`}
          label={group.project.title}
          count={group.totalCount}
          expanded={model.expandedSections[`project:${group.project.id}`] ?? true}
          showFolderIcon
          hiddenCount={group.hiddenCount}
          showMoreLabel={t('showMore', { count: group.hiddenCount })}
          addLabel={t('newInProject')}
          onToggle={handleToggleSection}
          onAdd={handleNewInProject}
          onShowMore={handleShowMore}
        >
          <ConversationSidebarRows
            items={group.conversations}
            rowLabels={rowLabels}
            onSelectConversation={handleSelectConversation}
          />
        </ConversationSidebarGroup>
      ))}
      {isEmpty ? (
        <div className="px-3 py-6 text-center text-xs text-sidebar-muted-foreground/80">
          {t('empty')}
        </div>
      ) : null}
      {model.archivedConversations.length > 0 ? (
        <ConversationSidebarGroup
          id="archived"
          label={t('archivedSection')}
          count={model.archivedConversations.length}
          expanded={model.expandedSections.archived ?? false}
          onToggle={handleToggleSection}
          className="mt-auto pt-2"
        >
          <ConversationSidebarRows
            items={model.archivedConversations}
            rowLabels={rowLabels}
            onSelectConversation={handleSelectConversation}
          />
        </ConversationSidebarGroup>
      ) : null}
    </ConversationSidebarShell>
  );
});
