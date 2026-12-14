import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input, ScrollArea, Spinner } from '@batonai/ui/components';
import { Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type MouseEvent, useState } from 'react';
import { IMemoryService } from '../memory/contract/memory.interface';
import { formatMemoryTime } from './memory-format';
import { memoryMessages } from './memory-i18n';
import { MemoryListPanel } from './memory-list-panel';
import { MemoryTreeRow } from './memory-tree-row';

export const MemoryFileTree = observer(function MemoryFileTree() {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

  const handleToggleDir = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.dirPath;
    if (!path) {
      return;
    }
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  });

  const handleSelectFile = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.filePath;
    if (path) {
      void memory.selectPath(path);
    }
  });

  const handleSelectTrash = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const trashPath = event.currentTarget.dataset.trashPath;
    if (trashPath) {
      void memory.selectTrash(trashPath);
    }
  });

  const handleSearchChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    void memory.search(event.target.value);
  });

  const handleShowActive = usePersistCallback(() => {
    memory.setViewMode('active');
  });

  const handleShowTrash = usePersistCallback(() => {
    memory.setViewMode('trash');
  });

  const formatDeleted = usePersistCallback((iso: string) =>
    t('deletedAt', { time: formatMemoryTime(iso) }),
  );

  const { model } = memory;
  const isTrash = model.viewMode === 'trash';
  const hasQuery = model.searchQuery.trim().length > 0;

  let content = (
    <ul className="flex flex-col gap-0.5 p-2">
      {model.fileTree.map((node) => (
        <MemoryTreeRow
          key={node.path}
          node={node}
          depth={0}
          selectedPath={model.selectedPath}
          collapsed={collapsed}
          onToggleDir={handleToggleDir}
          onSelectFile={handleSelectFile}
        />
      ))}
    </ul>
  );

  if (model.loadingEntries || model.searching) {
    content = (
      <div className="flex items-center justify-center p-6">
        <Spinner className="size-4 text-muted-foreground" />
      </div>
    );
  } else if (isTrash) {
    content = (
      <MemoryListPanel
        kind="trash"
        entries={model.trashEntries}
        selectedTrashPath={model.selectedTrashPath}
        emptyLabel={t('emptyTrash')}
        formatDeleted={formatDeleted}
        onSelectTrash={handleSelectTrash}
      />
    );
  } else if (hasQuery) {
    content = (
      <MemoryListPanel
        kind="search"
        hits={model.searchHits}
        selectedPath={model.selectedPath}
        emptyLabel={t('noSearchMatches')}
        onSelectFile={handleSelectFile}
      />
    );
  } else if (model.fileTree.length === 0) {
    content = <p className="p-4 text-center text-xs text-muted-foreground">{t('emptyFiles')}</p>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-border/60 p-2">
        <Button
          variant={isTrash ? 'ghost' : 'secondary'}
          size="xs"
          onClick={handleShowActive}
          className="flex-1"
        >
          {`${t('activeTab')} (${model.entries.length})`}
        </Button>
        <Button
          variant={isTrash ? 'secondary' : 'ghost'}
          size="xs"
          onClick={handleShowTrash}
          className="flex-1"
        >
          {`${t('trashTab')} (${model.trashEntries.length})`}
        </Button>
      </div>

      {!isTrash ? (
        <div className="shrink-0 border-b border-border/60 p-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              size="sm"
              value={model.searchQuery}
              placeholder={t('searchPlaceholder')}
              onChange={handleSearchChange}
              className="pl-7"
            />
          </div>
        </div>
      ) : null}

      <ScrollArea className="min-h-0 flex-1">{content}</ScrollArea>
    </div>
  );
});
