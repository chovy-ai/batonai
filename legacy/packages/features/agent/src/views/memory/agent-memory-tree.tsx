import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, FileTree, SearchInput } from '@batonai/ui/components';
import { BookOpen, ChevronRight, Lock, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo, useState } from 'react';
import { IAgentService, type MemorySelection } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { memoryBytesLabel, memoryCategoryKeys } from '../shared/memory-presentation';
import { AgentMemoryList } from './agent-memory-list';
import { AgentMemoryNavigatorHeader } from './agent-memory-navigator-header';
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
export const AgentMemoryTree = observer(function AgentMemoryTree({
  agentId,
  onSelect,
  onClear,
}: AgentMemoryTreeProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const categories = model?.categories ?? noCategories;
  const [view, setView] = useState('list');
  const [category, setCategory] = useState('');
  const [trash, setTrash] = useState(false);
  const names = useMemo(
    () => ['', ...new Set(['feedback', 'project', 'reference', ...categories.keys()])],
    [categories],
  );
  const nodes = useMemo(
    () =>
      memoryTreeNodes(
        category ? new Map([[category, categories.get(category) ?? []]]) : categories,
      ).filter((node) => !category || node.id === category),
    [categories, category],
  );
  const select = usePersistCallback((id: string) => onSelect(memorySelection(id)));
  const search = usePersistCallback((query: string) => {
    setTrash(false);
    void service.searchMemory(agentId, query);
  });
  const index = usePersistCallback(() => {
    setTrash(false);
    onSelect({ kind: 'index' });
  });
  const openTrash = usePersistCallback(() => setTrash((value) => !value));
  const filter = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    setCategory(event.currentTarget.dataset.category ?? '');
    setTrash(false);
  });
  return (
    <aside
      className="flex min-h-0 w-full shrink-0 flex-col bg-group md:w-67"
      aria-label={t('memoryTitle')}
    >
      <AgentMemoryNavigatorHeader
        agentId={agentId}
        view={view}
        onViewChange={setView}
        onClear={onClear}
      />
      <div className="px-3.5">
        <SearchInput
          aria-label={t('searchMemory')}
          placeholder={t('searchMemoryEllipsis')}
          value={model?.query ?? ''}
          onValueChange={search}
          size="document"
        />
      </div>
      <div className="mx-3.5 mt-2.5 flex shrink-0 flex-wrap gap-1 pb-2 ring-shadow-bottom">
        {names.map((name) => (
          <Button
            key={name}
            size="memory-filter"
            variant={name === category ? 'filter-selected' : 'subtle'}
            aria-pressed={name === category}
            onClick={filter}
            data-category={name}
          >
            {name
              ? memoryCategoryKeys[name]
                ? t(memoryCategoryKeys[name])
                : name
              : t('memoryAllCategories')}
          </Button>
        ))}
      </div>
      <div className="px-3 pt-2">
        <Button size="memory-index" variant="memory-index" onClick={index}>
          <BookOpen className="size-3.5 text-accent" />
          <span className="min-w-0 flex-1 text-left">MEMORY.md</span>
          <Badge size="index" variant="raised" className="min-w-15 font-medium shadow-none">
            {t('memoryAutoIndex')}
          </Badge>
        </Button>
      </div>
      <div className="relative -top-px flex shrink-0 items-center justify-between px-4 pb-1.5 pt-2.25 text-micro text-faint-foreground">
        <span className="font-semibold">{trash ? t('memoryTrashBadge') : t('memoryRecent')}</span>
        <span>{t('memoryUpdatedOrder')}</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        {view === 'tree' && model?.status === 'ready' && !trash && !model?.query.trim() ? (
          <FileTree
            label={t('memoryTreeView')}
            nodes={nodes}
            defaultExpanded={defaultExpandedFolders}
            selectedId={model && memorySelectionId(model.selected)}
            onSelect={select}
          />
        ) : (
          <AgentMemoryList
            agentId={agentId}
            category={category}
            trash={trash}
            onSelect={onSelect}
          />
        )}
      </div>
      <div className="shrink-0 ring-shadow-top">
        <Button
          size="memory-trash"
          variant={trash ? 'selected' : 'subtle'}
          onClick={openTrash}
          aria-expanded={trash}
        >
          <Trash className="relative -top-px size-3.5 text-muted-foreground" />
          <span className="relative -top-0.5 ml-0.5 flex-1 text-left">{t('memoryTrashBadge')}</span>
          <Badge size="counter" variant="soft" className="h-4.75 min-w-5 justify-center px-1.5">
            {model?.trash.length ?? 0}
          </Badge>
          <ChevronRight className="size-3 text-faint-foreground" />
        </Button>
      </div>
      <footer className="flex h-9 shrink-0 items-center gap-1.5 px-4 text-task-chip text-faint-foreground ring-shadow-top">
        <Lock size={12} />
        <span>{t('memoryLocalCapacity', { size: memoryBytesLabel(model?.totalBytes ?? 0) })}</span>
      </footer>
    </aside>
  );
});
