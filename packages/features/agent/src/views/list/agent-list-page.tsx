import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  Button,
  CollectionList,
  type CollectionSort,
  EmptyState,
  type MenuEntry,
} from '@batonai/ui/components';
import { Folder, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { getAgentListColumns } from './agent-list-columns';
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
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const columns = useMemo(() => getAgentListColumns(t), [t]);
  const copyAgentId = useMemo(
    () => ({
      label: t('copyAgentId'),
      copiedLabel: t('copiedAgentId'),
      errorLabel: t('copyAgentIdError'),
    }),
    [t],
  );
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
  const menu = useMemo(
    () =>
      (id: string): readonly MenuEntry[] => [
        { id: 'open', label: t('open'), onSelect: () => onOpen(id) },
        { id: 'duplicate', label: t('duplicate'), onSelect: () => onDuplicate(id) },
        {
          id: 'archive',
          label: archived ? t('restore') : t('archiveAgent'),
          icon: archived ? <RotateCcw /> : <Folder />,
          onSelect: () => (archived ? void changeArchive([id], false) : setArchiveIds([id])),
        },
      ],
    [t, archived, onOpen, onDuplicate],
  );
  const filtered = Boolean(
    query.trim() || display.filters.providers.length || display.filters.statuses.length,
  );
  const empty =
    status === 'error' ? (
      <EmptyState
        title={t('loadAgentsFailed')}
        description={error?.message}
        action={<Button onClick={retry}>{t('retry')}</Button>}
      />
    ) : (
      <EmptyState
        title={filtered ? t('noMatchingAgents') : t('noArchivedAgents')}
        action={
          filtered ? (
            <Button variant="outline" onClick={clear}>
              {t('clearFilters')}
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
            label={t('agent')}
            rows={ids}
            getRowId={rowId}
            getRowLabel={getName}
            columns={columns}
            visibleColumnIds={display.columns}
            sort={sort}
            onSortChange={sortChange}
            selectedIds={selected}
            onSelectionChange={setSelected}
            onOpen={onOpen}
            getRowMenu={menu}
            copyId={copyAgentId}
            loading={status === 'idle' || status === 'loading'}
            empty={empty}
            batchActions={
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={archived ? restoreSelected : archiveSelected}
              >
                {archived ? t('restore') : t('archive')}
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
        title={t('archiveAgentTitle')}
        description={t('archiveAgentDescription')}
        confirmLabel={t('archive')}
      />
    </div>
  );
});
