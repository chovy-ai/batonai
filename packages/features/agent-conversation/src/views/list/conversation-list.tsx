import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  Banner,
  Button,
  CommandDialog,
  type CommandOption,
  DropdownMenu,
  EmptyState,
  type MenuEntry,
  Skeleton,
} from '@batonai/ui/components';
import { Ellipsis, Plus, Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { conversationViewState } from '../conversation-view-state';
import { ConversationImportDialog } from './conversation-import-dialog';
import { ConversationListGroup } from './conversation-list-group';

interface ConversationListProps {
  readonly tabScope: object;
  readonly selectedId?: string;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab: (id: string) => void;
  readonly onNewConversation: (directory?: string) => void;
}

export const ConversationList = observer(function ConversationList({
  tabScope,
  selectedId,
  onOpen,
  onOpenInTab,
  onNewConversation,
}: ConversationListProps) {
  const service = useService(IAgentConversationService);
  const preferences = conversationViewState(tabScope);
  const [archived, setArchived] = useState(preferences.archived);
  const [importOpen, setImportOpen] = useState(false);
  const openImport = usePersistCallback(() => {
    setImportOpen(true);
    service.loadNativeHistory();
  });
  const toggleArchive = usePersistCallback((checked: boolean) => {
    preferences.archived = checked;
    setArchived(checked);
  });
  const addProject = usePersistCallback(() => void service.chooseProjectFolder());
  const toggleItems = useMemo<readonly MenuEntry[]>(
    () => [
      { id: 'add-project', label: '添加项目文件夹', onSelect: addProject },
      { id: 'import-history', label: '导入本地对话', onSelect: openImport },
      {
        id: 'archived',
        type: 'checkbox',
        label: '查看归档对话',
        checked: archived,
        onCheckedChange: toggleArchive,
      },
    ],
    [archived],
  );
  const retry = usePersistCallback(() => service.retryList());
  const newConversation = usePersistCallback(() => onNewConversation());
  const { ids, summaries, status, error, hiddenProjects } = service.list;
  const restore = usePersistCallback((id: string) => service.setProjectHidden(id, false));
  const projectRestoreItems = useMemo<readonly MenuEntry[]>(
    () =>
      hiddenProjects.map(({ id, title }) => ({
        id,
        label: `恢复项目：${title}`,
        onSelect: () => restore(id),
      })),
    [hiddenProjects],
  );
  const groups = archived ? service.list.archivedGroups : service.list.groups;
  const options: CommandOption[] = [];
  for (const { project, conversationIds } of groups) {
    for (const id of conversationIds) {
      const summary = summaries.get(id);
      if (summary) {
        options.push({
          value: id,
          label: conversationTitle(summary.title),
          description: summary.lastMessagePreview,
          keywords: [project.path, summary.cwd, summary.lastMessagePreview],
          group: project.title || '未分配项目',
        });
      }
    }
  }

  return (
    <aside aria-label="本机会话" className="flex size-full min-h-0 min-w-0 flex-col bg-card">
      <header className="flex h-12 shrink-0 items-center gap-1 border-b border-border px-3">
        <h1 className="min-w-0 flex-1 truncate text-label font-medium">
          {archived ? '已归档对话' : '本机会话'}
        </h1>
        <CommandDialog
          title="搜索对话"
          options={options}
          selectedValue={selectedId}
          onSelect={onOpen}
          placeholder="搜索标题、目录或最近消息…"
          loading={status === 'loading'}
          shortcut
          trigger={
            <Button variant="ghost" size="icon-sm" aria-label="搜索对话">
              <Search aria-hidden="true" />
            </Button>
          }
        />
        <Button variant="ghost" size="icon-sm" aria-label="新建对话" onClick={newConversation}>
          <Plus aria-hidden="true" />
        </Button>
        <DropdownMenu
          align="end"
          items={toggleItems}
          trigger={
            <Button variant="ghost" size="icon-sm" aria-label="会话列表选项">
              <Ellipsis aria-hidden="true" />
            </Button>
          }
        />
      </header>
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
      <div className="baton-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-auto px-2 py-2">
        {status === 'loading' && ids.length === 0 && (
          <div role="status" aria-label="正在加载对话" className="grid gap-2 p-2">
            <Skeleton shape="row" />
            <Skeleton shape="row" />
            <Skeleton shape="row" />
          </div>
        )}
        {groups.map(({ project, conversationIds }) => (
          <ConversationListGroup
            key={project.id}
            groupKey={project.id}
            title={project.title || '未分配项目'}
            directory={project.path}
            ids={conversationIds}
            tabScope={tabScope}
            selectedId={selectedId}
            onOpen={onOpen}
            onOpenInTab={onOpenInTab}
            onNewConversation={archived ? undefined : onNewConversation}
            canHide={!project.isDefault && !archived}
          />
        ))}
        {status === 'ready' && groups.length === 0 && (
          <EmptyState title={archived ? '没有归档对话' : '还没有对话'} />
        )}
        {!archived && projectRestoreItems.length > 0 && (
          <DropdownMenu
            items={projectRestoreItems}
            align="start"
            trigger={
              <Button variant="ghost" size="sm">
                已移除项目（{projectRestoreItems.length}）
              </Button>
            }
          />
        )}
      </div>
    </aside>
  );
});
