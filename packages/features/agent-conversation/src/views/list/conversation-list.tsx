import { useService } from '@batonai/bedrock/di/react';
import { useConversationListNavigation, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Banner,
  Button,
  ConversationSidebarHeader,
  ConversationSidebarSearch,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationImportDialog } from './conversation-import-dialog';
import { ConversationListBuckets } from './conversation-list-buckets';
import {
  type ConversationFilterMode,
  type ConversationGroupMode,
  type ConversationSortMode,
  collectSectionEntries,
} from './conversation-list-entries';
import { ConversationListResults } from './conversation-list-results';
import { ConversationListToolbarActions } from './conversation-list-toolbar';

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
  const [query, setQuery] = useState('');
  const [searchExpansion, setSearchExpansion] = useState<{ working?: boolean; archived?: boolean }>(
    {},
  );
  const [importOpen, setImportOpen] = useState(false);

  const openImport = usePersistCallback(() => {
    setImportOpen(true);
    service.loadNativeHistory();
  });
  const addProject = usePersistCallback(() => void service.chooseProjectFolder());
  const retry = usePersistCallback(() => service.retryList());
  const changeQuery = usePersistCallback((value: string) => {
    setQuery(value);
    setSearchExpansion({});
  });
  const clearFilters = usePersistCallback(() => {
    changeQuery('');
    setFilterMode('all');
  });
  const handleKeyDown = useConversationListNavigation(changeQuery);
  const searching = query.trim().length > 0;

  const { ids, summaries, status, error, hiddenProjects, projects, sections, sectionExpansion } =
    service.list;
  const activeProject = useMemo(
    () => (projectFilter ? projects.find(({ id }) => id === projectFilter) : undefined),
    [projectFilter, projects],
  );
  const newConversation = usePersistCallback(() => onNewConversation(activeProject?.path));
  const restore = usePersistCallback((id: string) => service.setProjectHidden(id, false));

  const { completedItems, pinnedItems, workingItems, archivedItems } = useMemo(
    () =>
      collectSectionEntries(sections, summaries, {
        projectFilter,
        sortMode,
        filterMode,
        groupMode,
        query,
        unassignedProjectTitle: t('unassignedProject'),
      }),
    [filterMode, groupMode, projectFilter, query, sections, sortMode, summaries, t],
  );

  const workingOpen = searching
    ? searchExpansion.working !== false
    : (sectionExpansion.working ?? true);
  const archivedOpen = searching
    ? searchExpansion.archived !== false
    : sectionExpansion.archived === true;
  const setExpanded = usePersistCallback((kind: 'working' | 'archived', open: boolean) => {
    if (searching) {
      setSearchExpansion((current) => ({ ...current, [kind]: open }));
    } else {
      service.setSectionExpanded(kind, open);
    }
  });
  const setWorkingOpen = usePersistCallback((open: boolean) => setExpanded('working', open));
  const setArchivedOpen = usePersistCallback((open: boolean) => setExpanded('archived', open));
  const showLoading = status === 'loading' && ids.length === 0;
  const draft = !searching && draftKey ? service.draftPreview(draftKey) : undefined;
  const hasAny =
    draft !== undefined ||
    completedItems.length + pinnedItems.length + workingItems.length + archivedItems.length > 0;
  const filtered = searching || filterMode !== 'all';

  return (
    <aside
      aria-label={t('conversationListRegion')}
      onKeyDown={handleKeyDown}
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
          filtered={filtered}
          pinnedItems={pinnedItems}
          completedItems={completedItems}
          selectedId={selectedId}
          onOpen={onOpen}
          onOpenInTab={onOpenInTab}
          onResumeDraft={onResumeDraft}
          clearFilters={clearFilters}
          onNewConversation={newConversation}
        />
        {!showLoading && workingItems.length > 0 && (
          <ConversationListBuckets
            kind="working"
            items={workingItems}
            open={workingOpen}
            selectedId={selectedId}
            onOpenChange={setWorkingOpen}
            onOpen={onOpen}
            onOpenInTab={onOpenInTab}
          />
        )}
      </div>
      {!showLoading && archivedItems.length > 0 && (
        <ConversationListBuckets
          kind="archived"
          items={archivedItems}
          open={archivedOpen}
          selectedId={selectedId}
          onOpenChange={setArchivedOpen}
          onOpen={onOpen}
          onOpenInTab={onOpenInTab}
        />
      )}
    </aside>
  );
});
