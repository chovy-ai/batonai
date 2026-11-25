import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  CopyButton,
  DropdownMenu,
  FileTree,
  type MenuEntry,
  SearchInput,
  TruncatedText,
  VirtualList,
} from '@batonai/ui/components';
import { Ellipsis, FolderOpen, Lock, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IAgentService, type MemorySelection } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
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
const noHits = [] as const;
const estimateHitHeight = () => 62;

export const AgentMemoryTree = observer(function AgentMemoryTree({
  agentId,
  onSelect,
  onClear,
}: AgentMemoryTreeProps) {
  const t = useTranslator(agentMessages);
  const locale = useLocale();
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const categories = model?.categories ?? noCategories;
  const trash = model?.trash ?? noTrash;
  const hits = model?.hits ?? noHits;
  const nodes = useMemo(
    () => memoryTreeNodes(categories, trash, locale),
    [categories, trash, locale],
  );
  const archived = Boolean(service.agent(agentId)?.archivedAt);
  const select = usePersistCallback((id: string) => onSelect(memorySelection(id)));
  const search = usePersistCallback((query: string) => void service.searchMemory(agentId, query));
  const openResult = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.path;
    if (path) {
      onSelect({ kind: 'entry', path });
    }
  });
  const hitKey = useMemo(() => (index: number) => hits[index]?.path ?? index, [hits]);
  const renderHit = useMemo(
    () => (index: number) => {
      const hit = hits[index];
      return hit ? (
        <div className="grid min-w-0 border-b border-divider pb-2">
          <Button
            size="sm"
            variant="ghost"
            data-path={hit.path}
            onClick={openResult}
            aria-label={hit.title}
          >
            <span className="min-w-0 flex-1 text-left">
              <TruncatedText text={hit.title} focusable={false} />
            </span>
          </Button>
          <p className="line-clamp-2 px-2">{hit.snippet}</p>
        </div>
      ) : null;
    },
    [hits],
  );
  const menu = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'clear',
        label: t('memoryClearAction'),
        icon: <Trash />,
        variant: 'destructive',
        onSelect: onClear,
      },
    ],
    [t, onClear],
  );
  const count = model?.entries.length ?? 0;
  return (
    <FileTree
      label={t('memoryTitle')}
      nodes={nodes}
      defaultExpanded={defaultExpandedFolders}
      selectedId={model && memorySelectionId(model.selected)}
      onSelect={select}
      header={
        <header className="flex h-9 items-center gap-2 pl-1">
          <FolderOpen size={16} className="shrink-0 text-muted-foreground" />
          <code className="flex-1 text-label font-medium">memory</code>
          <span className="text-caption text-muted-foreground">
            {t(count === 1 ? 'memoryCountSingular' : 'memoryCount', { count })}
          </span>
          <CopyButton
            size="icon-xs"
            value={model?.index?.root ?? ''}
            label={t('copyMemoryRootLabel')}
            copiedLabel={t('copiedMemoryRootLabel')}
            disabled={!model?.index?.root}
          />
          {!archived && count > 0 && (
            <DropdownMenu
              items={menu}
              trigger={
                <Button variant="ghost" size="icon-xs" aria-label={t('moreMemoryActions')}>
                  <Ellipsis />
                </Button>
              }
            />
          )}
        </header>
      }
      search={
        <SearchInput
          aria-label={t('searchMemory')}
          placeholder={t('searchMemoryEllipsis')}
          size="sm"
          surface="transparent"
          value={model?.query ?? ''}
          onValueChange={search}
        />
      }
      searchResults={
        model?.query.trim() ? (
          <div className="flex min-h-0 flex-1 flex-col gap-1 text-caption text-muted-foreground">
            {model.searchLoad.status === 'loading' && <p role="status">{t('searching')}</p>}
            {model.searchLoad.error && <p role="alert">{model.searchLoad.error.message}</p>}
            {model.searchLoad.status === 'ready' && !model.hits.length && (
              <p>{t('noMatchingMemory')}</p>
            )}
            {hits.length > 0 && (
              <VirtualList
                key={model.query}
                label={t('memorySearchResultsAria')}
                count={hits.length}
                getItemKey={hitKey}
                renderItem={renderHit}
                estimateSize={estimateHitHeight}
                dynamicHeight
              />
            )}
          </div>
        ) : undefined
      }
      footer={
        <p className="flex items-center gap-2 text-micro text-muted-foreground">
          <Lock size={14} />
          {t('memoryStoredLocally')}
        </p>
      }
    />
  );
});
