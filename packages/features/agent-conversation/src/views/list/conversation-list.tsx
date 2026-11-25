import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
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
  const service = useService(IAgentConversationService);
  const [sortMode, setSortMode] = useState<ConversationSortMode>('updated');
  const [filterMode, setFilterMode] = useState<ConversationFilterMode>('all');
  const [groupMode, setGroupMode] = useState<ConversationGroupMode>('status');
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
      }),
    [filterMode, groupMode, projectFilter, sections, sortMode, summaries],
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
    <aside aria-label="对话列表" className="flex size-full min-h-0 min-w-0 flex-col bg-sidebar">
      <ConversationSidebarHeader
        title="对话"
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
          title={status === 'error' ? '无法加载对话' : '操作失败'}
          description={error.message}
          action={
            <Button variant="outline" size="xs" onClick={retry}>
              刷新
            </Button>
          }
        />
      )}
      <div className="baton-scrollbar flex min-h-0 flex-1 flex-col overflow-auto px-1.5 pb-1.5">
        {showLoading && (
          <div role="status" aria-label="正在加载对话" className="grid gap-2 p-2">
            <Skeleton shape="row" />
            <Skeleton shape="row" />
            <Skeleton shape="row" />
          </div>
        )}
        {!showLoading && completedItems.length > 0 && (
          <div className="flex flex-col gap-0.5">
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
            title={filterMode !== 'all' ? '没有匹配的对话' : '还没有对话'}
            action={
              filterMode !== 'all' ? (
                <Button size="sm" variant="outline" onClick={clearFilters}>
                  清空筛选
                </Button>
              ) : (
                <Button size="sm" onClick={newConversation}>
                  新建对话
                </Button>
              )
            }
          />
        )}
      </div>
      {!showLoading && (
        <ConversationListBuckets
          workingItems={workingItems}
          archivedItems={archivedItems}
          workingOpen={workingOpen}
          archivedOpen={archivedOpen}
          selectedId={selectedId}
          onWorkingOpenChange={setWorkingOpen}
          onArchivedOpenChange={setArchivedOpen}
          onOpen={onOpen}
          onOpenInTab={onOpenInTab}
        />
      )}
    </aside>
  );
});
