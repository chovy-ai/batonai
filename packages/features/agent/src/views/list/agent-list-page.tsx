import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  AlertDialog,
  Button,
  CollectionList,
  type CollectionSort,
  EmptyState,
  type MenuEntry,
  toast,
} from '@batonai/ui/components';
import { Copy, Folder, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentListColumns } from './agent-list-columns';
import { AgentListGuide } from './agent-list-guide';
import { AgentListHeader } from './agent-list-header';

interface AgentListPageProps {
  onCreate: () => void;
  onOpen: (agentId: string) => void;
  onDuplicate: (agentId: string) => void;
}

function rowId(id: string) {
  return id;
}

export const AgentListPage = observer(function AgentListPage({
  onCreate,
  onOpen,
  onDuplicate,
}: AgentListPageProps) {
  const service = useService(IAgentService);
  const { display, ids, status, error, query, activeIds } = service.agents;
  const activeCount = activeIds.length;
  const archived = display.scope === 'archived';
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [archiveIds, setArchiveIds] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const visibleSelection = useMemo(() => ids.filter((id) => selected.has(id)), [ids, selected]);

  const scopeChange = usePersistCallback(() => setSelected(new Set()));
  const sort = useMemo<CollectionSort>(
    () => ({
      columnId: display.sort.field,
      direction: display.sort.direction === 'asc' ? 'ascending' : 'descending',
    }),
    [display.sort],
  );
  const sortChange = usePersistCallback(({ columnId, direction }: CollectionSort) => {
    if (columnId === 'name' || columnId === 'created_at') {
      service.setListDisplay('agents', {
        ...display,
        sort: { field: columnId, direction: direction === 'ascending' ? 'asc' : 'desc' },
      });
    }
  });
  const clear = usePersistCallback(() => {
    service.setListQuery('agents', '');
    service.setListDisplay('agents', { ...display, filters: { providers: [], statuses: [] } });
  });
  const retry = usePersistCallback(() => void service.refreshList('agents'));
  const catalog = service.agents.catalog;
  const names = useMemo(
    () => new Map(catalog.map(({ agentId, name }) => [agentId, name])),
    [catalog],
  );
  const getName = useMemo(() => (id: string) => names.get(id) ?? id, [names]);
  const changeArchive = usePersistCallback(async (targets: readonly string[], archive: boolean) => {
    setBusy(true);
    await Promise.allSettled(
      targets.map((id) => (archive ? service.archive(id) : service.restore(id))),
    );
    setSelected(new Set());
    setArchiveIds([]);
    setBusy(false);
  });
  const confirmArchive = usePersistCallback(() => void changeArchive(archiveIds, true));
  const cancelArchive = usePersistCallback((open: boolean) => {
    if (!open) {
      setArchiveIds([]);
    }
  });
  const archiveSelected = usePersistCallback(() => setArchiveIds(visibleSelection));
  const restoreSelected = usePersistCallback(() => void changeArchive(visibleSelection, false));
  const copy = usePersistCallback((id: string) => {
    void navigator.clipboard.writeText(id).then(
      () => toast.success('已复制智能体 ID'),
      () => toast.error('无法复制智能体 ID'),
    );
  });
  const menu = useMemo(
    () =>
      (id: string): readonly MenuEntry[] => [
        { id: 'open', label: '打开', onSelect: () => onOpen(id) },
        { id: 'copy', label: '复制智能体 ID', icon: <Copy />, onSelect: () => copy(id) },
        { id: 'duplicate', label: '复制一个', onSelect: () => onDuplicate(id) },
        {
          id: 'archive',
          label: archived ? '恢复' : '归档智能体',
          icon: archived ? <RotateCcw /> : <Folder />,
          onSelect: () => (archived ? void changeArchive([id], false) : setArchiveIds([id])),
        },
      ],
    [archived, onOpen, onDuplicate],
  );
  const filtered = Boolean(
    query.trim() || display.filters.providers.length || display.filters.statuses.length,
  );
  const empty =
    status === 'error' ? (
      <EmptyState
        title="无法加载智能体"
        description={error?.message}
        action={<Button onClick={retry}>重试</Button>}
      />
    ) : (
      <EmptyState
        title={filtered ? '没有匹配的智能体' : '没有已归档的智能体'}
        action={
          filtered ? (
            <Button variant="outline" onClick={clear}>
              清除筛选
            </Button>
          ) : undefined
        }
      />
    );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <AgentListHeader onCreate={onCreate} onScopeChange={scopeChange} />
      {status === 'ready' && !archived && !activeCount && !filtered ? (
        <AgentListGuide onCreate={onCreate} />
      ) : (
        <div className="min-h-0 flex-1">
          <CollectionList
            label="智能体"
            rows={ids}
            getRowId={rowId}
            getRowLabel={getName}
            columns={agentListColumns}
            visibleColumnIds={display.columns}
            sort={sort}
            onSortChange={sortChange}
            selectedIds={selected}
            onSelectionChange={setSelected}
            onOpen={onOpen}
            getRowMenu={menu}
            loading={status === 'idle' || status === 'loading'}
            empty={empty}
            batchActions={
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={archived ? restoreSelected : archiveSelected}
              >
                {archived ? '恢复' : '归档'}
              </Button>
            }
          />
        </div>
      )}
      <AlertDialog
        open={archiveIds.length > 0}
        onOpenChange={cancelArchive}
        onConfirm={confirmArchive}
        busy={busy}
        title="归档智能体"
        description="归档后无法修改智能体，也无法创建对话。你可以随时恢复。"
        confirmLabel="归档"
      />
    </div>
  );
});
