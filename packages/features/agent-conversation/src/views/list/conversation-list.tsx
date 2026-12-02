import { useService } from '@batonai/bedrock/di/react';
import { useConversationListSelection, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Banner,
  Button,
  ConversationListSelection,
  ConversationSidebarHeader,
  ConversationSidebarSearch,
  formatConversationDraftPreview,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { useConversationArchiveSelection } from './conversation-archive-feedback';
import { ConversationImportDialog } from './conversation-import-dialog';
import { ConversationListBuckets } from './conversation-list-buckets';
import {
  type ConversationFilterMode,
  type ConversationGroupMode,
  type ConversationSortMode,
  collectSectionEntries,
  type FlatSessionEntry,
} from './conversation-list-entries';
import { ConversationListResults } from './conversation-list-results';
import { ConversationListToolbarActions } from './conversation-list-toolbar';
import { useConversationListExpansion } from './use-conversation-list-expansion';

interface ConversationListProps {
  readonly selectedId?: string;
  readonly draftKey?: string;
  readonly onResumeDraft: () => void;
  readonly projectFilter?: string;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab?: (id: string) => void;
  readonly onNewConversation: (directory?: string) => void;
}
export const ConversationList = observer(function ConversationList({
  selectedId,
  draftKey,
  onResumeDraft,
  projectFilter,
  onOpen,
  onOpenInTab,
  onNewConversation,
}: ConversationListProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const [sortMode, setSortMode] = useState<ConversationSortMode>('updated');
  const [filterMode, setFilterMode] = useState<ConversationFilterMode>('all');
  const [groupMode, setGroupMode] = useState<ConversationGroupMode>('status');
  const [importOpen, setImportOpen] = useState(false);
  const {
    query,
    changeQuery,
    searching,
    workingOpen,
    archivedOpen,
    setWorkingOpen,
    setArchivedOpen,
  } = useConversationListExpansion(service);
  const selection = useConversationListSelection(changeQuery);
  const openImport = usePersistCallback(() => {
    setImportOpen(true);
    service.loadNativeHistory();
  });
  const addProject = usePersistCallback(() => void service.chooseProjectFolder());
  const retry = usePersistCallback(() => service.retryList());
  const clearFilters = usePersistCallback(() => {
    changeQuery('');
    setFilterMode('all');
  });
  const { ids, summaries, status, error, hiddenProjects, projects, sections } = service.list;
  const activeProject = projects.find(({ id }) => id === projectFilter);
  const newConversation = usePersistCallback(() => onNewConversation(activeProject?.path));
  const restore = usePersistCallback((id: string) => service.setProjectHidden(id, false));
  const { completedItems, pinnedItems, workingItems, archivedItems } = collectSectionEntries(
    sections,
    summaries,
    {
      projectFilter,
      sortMode,
      filterMode,
      groupMode,
      query,
      unassignedProjectTitle: t('unassignedProject'),
    },
  );
  const { changeArchive, canArchive, canRestore } = useConversationArchiveSelection(
    service,
    selection.selected,
    selection.clear,
  );
  const showLoading = status === 'loading' && ids.length === 0;
  const draftMatches =
    draftKey && (filterMode === 'all' || service.draft(draftKey)?.provider === filterMode);
  const draft =
    !searching && draftMatches
      ? formatConversationDraftPreview(service.draftPreview(draftKey))
      : undefined;
  const hasAny =
    draft !== undefined ||
    completedItems.length + pinnedItems.length + workingItems.length + archivedItems.length > 0;
  const renderBucket = (
    kind: 'working' | 'archived',
    items: readonly FlatSessionEntry[],
    open: boolean,
    onOpenChange: (open: boolean) => void,
  ) =>
    !showLoading &&
    items.length > 0 && (
      <ConversationListBuckets
        kind={kind}
        items={items}
        open={open}
        selectedId={selectedId}
        onOpenChange={onOpenChange}
        onOpen={onOpen}
        onOpenInTab={onOpenInTab}
        selection={selection.selected}
        onChangeSelectedArchive={changeArchive}
      />
    );
  return (
    <aside
      aria-label={t('conversationListRegion')}
      ref={selection.ref}
      onClickCapture={selection.onClickCapture}
      onKeyDown={selection.onKeyDown}
      className="flex size-full min-h-0 min-w-0 flex-col bg-background"
    >
      <ConversationSidebarHeader
        title={t('conversationsTitle')}
        actions={
          <ConversationListToolbarActions
            sortMode={sortMode}
            filterMode={filterMode}
            groupMode={groupMode}
            hiddenProjects={hiddenProjects}
            onSortModeChange={setSortMode}
            onFilterModeChange={setFilterMode}
            onGroupModeChange={setGroupMode}
            onAddProject={addProject}
            onOpenImport={openImport}
            onRestoreProject={restore}
          />
        }
      />
      <ConversationSidebarSearch
        value={query}
        onValueChange={changeQuery}
        onCreate={newConversation}
      />
      <ConversationImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onOpenConversation={onOpen}
      />
      {error && (
        <Banner
          variant="destructive"
          title={status === 'error' ? t('loadConversationsFailed') : t('actionFailed')}
          description={error.message}
          action={
            <Button variant="outline" size="xs" onClick={retry}>
              {t('refresh')}
            </Button>
          }
        />
      )}
      <div className="baton-scrollbar flex min-h-0 flex-1 flex-col overflow-auto">
        <ConversationListResults
          showLoading={showLoading}
          draft={draft}
          empty={status === 'ready' && !hasAny}
          filtered={searching || filterMode !== 'all'}
          pinnedItems={pinnedItems}
          completedItems={completedItems}
          selectedId={selectedId}
          onOpen={onOpen}
          onOpenInTab={onOpenInTab}
          onResumeDraft={onResumeDraft}
          clearFilters={clearFilters}
          onNewConversation={newConversation}
          selection={selection.selected}
          onChangeSelectedArchive={changeArchive}
        />
        {renderBucket('working', workingItems, workingOpen, setWorkingOpen)}
      </div>
      {renderBucket('archived', archivedItems, archivedOpen, setArchivedOpen)}
      <ConversationListSelection
        count={selection.selected.size}
        active={canArchive}
        archived={canRestore}
        onClear={selection.clear}
        onChangeArchive={changeArchive}
      />
    </aside>
  );
});
