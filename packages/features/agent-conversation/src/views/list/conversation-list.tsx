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
  PageHeader,
  Skeleton,
  Tooltip,
} from '@batonai/ui/components';
import { Ellipsis, Plus, Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { ConversationImportDialog } from './conversation-import-dialog';
import { ConversationListSection } from './conversation-list-section';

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
  const [importOpen, setImportOpen] = useState(false);
  const openImport = usePersistCallback(() => {
    setImportOpen(true);
    service.loadNativeHistory();
  });
  const addProject = usePersistCallback(() => void service.chooseProjectFolder());
  const toggleItems = useMemo<readonly MenuEntry[]>(
    () => [
      { id: 'add-project', label: '添加项目文件夹', onSelect: addProject },
      { id: 'import-history', label: '导入本地对话', onSelect: openImport },
    ],
    [],
  );
  const retry = usePersistCallback(() => service.retryList());
  const newConversation = usePersistCallback(() => onNewConversation());
  const { ids, summaries, status, error, hiddenProjects, sections } = service.list;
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
  const options = useMemo(() => {
    const results: CommandOption[] = [];
    for (const { kind, groups } of sections) {
      if (kind === 'archived') {
        continue;
      }
      for (const { project, conversationIds } of groups) {
        for (const id of conversationIds) {
          const summary = summaries.get(id);
          if (summary) {
            results.push({
              value: id,
              label: conversationTitle(summary.title),
              description: summary.lastMessagePreview,
              keywords: [project.path, summary.cwd, summary.lastMessagePreview],
              group: project.title || '未分配项目',
            });
          }
        }
      }
    }
    return results;
  }, [sections, summaries]);
  const showLoading = status === 'loading' && ids.length === 0;
  const hasConversations = sections.some(({ groups }) =>
    groups.some(({ conversationIds }) => conversationIds.length > 0),
  );

  return (
    <aside aria-label="本机会话" className="flex size-full min-h-0 min-w-0 flex-col bg-sidebar">
      <PageHeader
        title="本机会话"
        actions={
          <>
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
            <Tooltip content="新建对话">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="新建对话"
                onClick={newConversation}
              >
                <Plus aria-hidden="true" />
              </Button>
            </Tooltip>
            <DropdownMenu
              align="end"
              items={toggleItems}
              trigger={
                <Button variant="ghost" size="icon-sm" aria-label="会话列表选项">
                  <Ellipsis aria-hidden="true" />
                </Button>
              }
            />
          </>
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
      <div className="baton-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-auto px-2 py-2">
        {showLoading && (
          <div role="status" aria-label="正在加载对话" className="grid gap-2 p-2">
            <Skeleton shape="row" />
            <Skeleton shape="row" />
            <Skeleton shape="row" />
          </div>
        )}
        {!showLoading &&
          sections.map((section) => (
            <ConversationListSection
              key={section.kind}
              section={section}
              tabScope={tabScope}
              selectedId={selectedId}
              onOpen={onOpen}
              onOpenInTab={onOpenInTab}
              onNewConversation={onNewConversation}
            />
          ))}
        {status === 'ready' && !hasConversations && (
          <EmptyState
            title="还没有对话"
            action={
              <Button size="sm" onClick={newConversation}>
                新建对话
              </Button>
            }
          />
        )}
        {projectRestoreItems.length > 0 && (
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
