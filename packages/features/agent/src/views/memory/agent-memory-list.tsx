import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, TruncatedText, VirtualList } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IAgentService, type MemorySelection } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentMemoryItem } from './agent-memory-item';

const estimateSize = () => 62;
const noEntries = [] as const;
export const AgentMemoryList = observer(function AgentMemoryList({
  agentId,
  category,
  trash,
  onSelect,
}: {
  agentId: string;
  category: string;
  trash: boolean;
  onSelect: (selection: MemorySelection) => void;
}) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const query = model?.query.trim() ?? '';
  const search = Boolean(query) && !trash;
  const entries = model?.recentEntries ?? noEntries;
  const paths = useMemo(
    () =>
      trash
        ? (model?.trash ?? []).map((item) => item.trashPath)
        : entries
            .filter((entry) => !category || entry.path.startsWith(`${category}/`))
            .map((entry) => entry.path),
    [trash, model?.trash, entries, category],
  );
  const hits = useMemo(
    () => (model?.hits ?? []).filter((hit) => !category || hit.path.startsWith(`${category}/`)),
    [model?.hits, category],
  );
  const openHit = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.path;
    if (path) {
      onSelect({ kind: 'entry', path });
    }
  });
  const render = useMemo(
    () => (index: number) =>
      search
        ? hits[index] && (
            <div className="grid gap-1 px-3 pb-2">
              <Button
                size="memory-index"
                variant="ghost"
                onClick={openHit}
                data-path={hits[index].path}
              >
                <TruncatedText text={hits[index].title} focusable={false} />
              </Button>
              <p className="line-clamp-2 px-2 text-caption text-muted-foreground">
                {hits[index].snippet}
              </p>
            </div>
          )
        : paths[index] && (
            <AgentMemoryItem
              agentId={agentId}
              path={paths[index]}
              trash={trash}
              separator={index > 0 && paths[index - 1] !== model?.selectedEntry?.path}
              onSelect={onSelect}
            />
          ),
    [search, hits, paths, agentId, trash, onSelect, model?.selectedEntry?.path],
  );
  const itemKey = useMemo(
    () => (index: number) => (search ? hits[index]?.path : paths[index]) ?? index,
    [search, hits, paths],
  );
  const retry = usePersistCallback(() => void service.refreshMemory(agentId));
  if (model?.status === 'loading' && !entries.length) {
    return (
      <p role="status" className="p-4 text-caption text-muted-foreground">
        {t('loading')}
      </p>
    );
  }
  if (model?.status === 'error') {
    return (
      <div className="grid gap-2 p-4 text-caption">
        <p role="alert">{model.error?.message}</p>
        <Button size="sm" variant="outline" onClick={retry}>
          {t('retry')}
        </Button>
      </div>
    );
  }
  const count = search ? hits.length : paths.length;
  return (
    <>
      {search && model?.searchLoad.status === 'loading' && (
        <p role="status" className="px-4 text-caption text-muted-foreground">
          {t('searching')}
        </p>
      )}
      {search && model?.searchLoad.error && (
        <p role="alert" className="px-4 text-caption text-destructive">
          {model.searchLoad.error.message}
        </p>
      )}
      {!count && (
        <p className="p-4 text-caption text-muted-foreground">
          {search ? t('noMatchingMemory') : trash ? t('memoryTrashEmpty') : t('noMemoryYet')}
        </p>
      )}
      <VirtualList
        label={
          search ? t('memorySearchResultsAria') : trash ? t('memoryTrashBadge') : t('memoryTitle')
        }
        count={count}
        getItemKey={itemKey}
        renderItem={render}
        estimateSize={estimateSize}
        dynamicHeight={search}
      />
    </>
  );
});
