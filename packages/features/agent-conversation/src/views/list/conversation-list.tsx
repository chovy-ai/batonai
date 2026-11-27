import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Banner,
  Button,
  ConversationSidebarHeader,
  EmptyState,
  Skeleton,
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
import { ConversationListRow } from './conversation-list-row';
import { ConversationListToolbarActions } from './conversation-list-toolbar';

interface ConversationListProps {
  readonly tabScope: object;
  readonly selectedId?: string;
  readonly projectFilter?: string;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab?: (id: string) => void;
  readonly onNewConversation: (directory?: string) => void;
}

export const ConversationList = observer(function ConversationList({
  selectedId,
  projectFilter,
  onOpen,
  onOpenInTab,
  onNewConversation,
}: ConversationListProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const [sortMode, setSortMode] = useState<ConversationSortMode>('updated');
  const [filterMode, setFilterMode] = useState<ConversationFilterMode>('all');
  const [groupMode, setGroupMode] = useState<ConversationGroupMode>('none');
  const [importOpen, setImportOpen] = useState(false);

  const openImport = usePersistCallback(() => {
    setImportOpen(true);
    service.loadNativeHistory();
  });
  const addProject = usePersistCallback(() => void service.chooseProjectFolder());
  const retry = usePersistCallback(() => service.retryList());
  const clearFilters = usePersistCallback(() => setFilterMode('all'));

  const { ids, summaries, status, error, hiddenProjects, projects, sections, sectionExpansion } =
    service.list;
  const activeProject = useMemo(
    () => (projectFilter ? projects.find(({ id }) => id === projectFilter) : undefined),
    [projectFilter, projects],
  );
  const newConversation = usePersistCallback(() => onNewConversation(activeProject?.path));
  const restore = usePersistCallback((id: string) => service.setProjectHidden(id, false));

  const { completedItems, workingItems, archivedItems } = useMemo(
    () =>
      collectSectionEntries(sections, summaries, {
        projectFilter,
        sortMode,
        filterMode,
        groupMode,
        unassignedProjectTitle: t('unassignedProject'),
      }),
    [filterMode, groupMode, projectFilter, sections, sortMode, summaries, t],
  );

  const workingOpen = sectionExpansion.working ?? true;
  const setWorkingOpen = usePersistCallback((open: boolean) =>
    service.setSectionExpanded('working', open),
  );
  const archivedOpen = sectionExpansion.archived === true;
  const setArchivedOpen = usePersistCallback((open: boolean) =>
    service.setSectionExpanded('archived', open),
  );
  const showLoading = status === 'loading' && ids.length === 0;
  const hasAny = completedItems.length + workingItems.length + archivedItems.length > 0;

  return (
    <aside
      aria-label={t('conversationListRegion')}
      className="flex size-full min-h-0 min-w-0 flex-col bg-background"
    >
      <ConversationSidebarHeader
        title={t('conversationsTitle')}
        onNewConversation={newConversation}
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
        <div className="px-2 pb-1.5">
          {showLoading && (
            <div role="status" aria-label={t('loadingConversations')} className="grid gap-2 p-2">
              <Skeleton shape="row" />
              <Skeleton shape="row" />
              <Skeleton shape="row" />
            </div>
          )}
          {!showLoading && completedItems.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {completedItems.map((item) => (
                <ConversationListRow
                  key={item.id}
                  conversationId={item.id}
                  projectTitle={item.projectTitle}
                  projectPath={item.projectPath}
                  projectIconDataUrl={item.projectIconDataUrl}
                  isDefaultProject={item.isDefaultProject}
                  selected={item.id === selectedId}
                  onOpen={onOpen}
                  onOpenInTab={onOpenInTab}
                />
              ))}
            </div>
          )}
          {!showLoading && status === 'ready' && !hasAny && (
            <EmptyState
              title={filterMode !== 'all' ? t('noMatchingConversations') : t('noConversationsYet')}
              action={
                filterMode !== 'all' ? (
                  <Button size="sm" variant="outline" onClick={clearFilters}>
                    {t('clearFilters')}
                  </Button>
                ) : (
                  <Button size="sm" onClick={newConversation}>
                    {t('newConversation')}
                  </Button>
                )
              }
            />
          )}
        </div>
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
