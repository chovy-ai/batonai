import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  DropdownMenu,
  FileTree,
  type MenuEntry,
  SearchInput,
  toast,
} from '@batonai/ui/components';
import { Copy, Ellipsis, FolderOpen, Lock, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IAgentService, type MemorySelection } from '../../agent/agent.interface';
import {
  defaultExpandedFolders,
  memorySelection,
  memorySelectionId,
  memoryTreeNodes,
} from './memory-tree-nodes';

interface AgentMemoryTreeProps {
  agentId: string;
  onSelect: (selection: MemorySelection) => void;
  onClear: () => void;
}
const noCategories = new Map();
const noTrash = [] as const;

export const AgentMemoryTree = observer(function AgentMemoryTree({
  agentId,
  onSelect,
  onClear,
}: AgentMemoryTreeProps) {
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const categories = model?.categories ?? noCategories;
  const trash = model?.trash ?? noTrash;
  const nodes = useMemo(() => memoryTreeNodes(categories, trash), [categories, trash]);
  const archived = Boolean(service.agent(agentId)?.archivedAt);
  const select = usePersistCallback((id: string) => onSelect(memorySelection(id)));
  const search = usePersistCallback((query: string) => void service.searchMemory(agentId, query));
  const openResult = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.path;
    if (path) {
      onSelect({ kind: 'entry', path });
    }
  });
  const copy = usePersistCallback(() => {
    const path = model?.index?.root;
    if (path) {
      void navigator.clipboard.writeText(path).then(
        () => toast.success('已复制记忆目录路径'),
        () => toast.error('无法复制记忆目录路径'),
      );
    }
  });
  const menu = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'clear',
        label: '清空记忆',
        icon: <Trash />,
        variant: 'destructive',
        onSelect: onClear,
      },
    ],
    [onClear],
  );
  const count = model?.entries.length ?? 0;
  return (
    <FileTree
      label="记忆"
      nodes={nodes}
      defaultExpanded={defaultExpandedFolders}
      selectedId={model && memorySelectionId(model.selected)}
      onSelect={select}
      header={
        <header className="flex h-9 items-center gap-2 pl-1">
          <FolderOpen size={16} className="shrink-0 text-muted-foreground" />
          <code className="flex-1 text-label font-medium">memory</code>
          <span className="text-caption text-muted-foreground">{`${count} 条记忆`}</span>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="复制记忆目录路径"
            disabled={!model?.index?.root}
            onClick={copy}
          >
            <Copy />
          </Button>
          {!archived && count > 0 && (
            <DropdownMenu
              items={menu}
              trigger={
                <Button variant="ghost" size="icon-xs" aria-label="更多记忆操作">
                  <Ellipsis />
                </Button>
              }
            />
          )}
        </header>
      }
      search={
        <SearchInput
          aria-label="搜索记忆"
          placeholder="搜索记忆…"
          size="sm"
          surface="transparent"
          value={model?.query ?? ''}
          onValueChange={search}
        />
      }
      searchResults={
        model?.query.trim() ? (
          <div className="grid gap-1 text-caption text-muted-foreground">
            {model.searchLoad.status === 'loading' && <p role="status">搜索中…</p>}
            {model.searchLoad.error && <p role="alert">{model.searchLoad.error.message}</p>}
            {model.searchLoad.status === 'ready' && !model.hits.length && <p>没有匹配的记忆</p>}
            {model.hits.map(({ path, title, snippet }) => (
              <div key={path} className="grid border-b border-border pb-2">
                <Button size="sm" variant="ghost" data-path={path} onClick={openResult}>
                  {title}
                </Button>
                <p className="line-clamp-2 px-2">{snippet}</p>
              </div>
            ))}
          </div>
        ) : undefined
      }
      footer={
        <p className="flex items-center gap-2 text-micro text-muted-foreground">
          <Lock size={14} />
          存储在此设备
        </p>
      }
    />
  );
});
