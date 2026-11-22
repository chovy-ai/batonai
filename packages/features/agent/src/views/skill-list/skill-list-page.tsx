import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  CollectionList,
  type CollectionSort,
  EmptyState,
  type MenuEntry,
  PageHeader,
  Tooltip,
} from '@batonai/ui/components';
import { BookOpenText, Plus, Trash, Users } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { DeleteSkillDialog } from '../skill-shared/delete-skill-dialog';
import { SkillAddToAgentsDialog } from '../skill-shared/skill-add-to-agents-dialog';
import { CreateSkillDialog } from './create-skill-dialog';
import { skillListColumns } from './skill-list-columns';
import { SkillListControls } from './skill-list-controls';
import { isSkillSortField } from './skill-list-design';
import { SkillListDisplay } from './skill-list-display';
import { SkillListGuide } from './skill-list-guide';

const rowId = (id: string) => id;
type SkillDialog = { kind: 'create' } | { kind: 'add' | 'delete'; skillId: string };

export interface SkillListViewState {
  scrollTop: number;
}

interface SkillListPageProps {
  onOpen: (skillId: string) => void;
  viewState: SkillListViewState;
}

export const SkillListPage = observer(function SkillListPage({
  onOpen,
  viewState,
}: SkillListPageProps) {
  const service = useService(IAgentService);
  const { ids, display, query, catalog, status, error } = service.skills;
  const [dialog, setDialog] = useState<SkillDialog>();
  const panel = useRef<HTMLDivElement>(null);
  const filtered = Boolean(query.trim() || display.filters.agentIds.length);
  const guide = status === 'ready' && !catalog.length && !filtered;
  const loading = status === 'idle' || status === 'loading';

  useLayoutEffect(() => {
    if (!guide && !loading) {
      const viewport = panel.current?.querySelector('[data-slot="table"]')?.parentElement;
      if (viewport) {
        viewport.scrollTop = viewState.scrollTop;
      }
    }
  }, [guide, loading, viewState]);

  const rowLabel = useMemo(() => {
    const names = new Map(catalog.map(({ skill }) => [skill.skillId, skill.name]));
    return (id: string) => names.get(id) ?? id;
  }, [catalog]);
  const create = usePersistCallback(() => setDialog({ kind: 'create' }));
  const close = usePersistCallback(() => setDialog(undefined));
  const created = usePersistCallback((id: string) => {
    close();
    onOpen(id);
  });
  const retry = usePersistCallback(() => void service.refreshList('skills'));
  const clear = usePersistCallback(() => {
    service.setListQuery('skills', '');
    service.setListDisplay('skills', { ...display, filters: { agentIds: [] } });
  });
  const sort = useMemo<CollectionSort>(
    () => ({
      columnId: display.sort.field,
      direction: display.sort.direction === 'asc' ? 'ascending' : 'descending',
    }),
    [display.sort],
  );
  const sortBy = usePersistCallback(({ columnId, direction }: CollectionSort) => {
    if (isSkillSortField(columnId)) {
      service.setListDisplay('skills', {
        ...display,
        sort: { field: columnId, direction: direction === 'ascending' ? 'asc' : 'desc' },
      });
    }
  });
  const menu = useMemo(
    () =>
      (skillId: string): readonly MenuEntry[] => [
        { id: 'open', label: '打开', onSelect: () => onOpen(skillId) },
        {
          id: 'add',
          label: '添加到智能体',
          icon: <Users />,
          onSelect: () => setDialog({ kind: 'add', skillId }),
        },
        {
          id: 'delete',
          label: '删除',
          icon: <Trash />,
          variant: 'destructive',
          onSelect: () => setDialog({ kind: 'delete', skillId }),
        },
      ],
    [onOpen],
  );
  const empty =
    status === 'error' ? (
      <EmptyState
        title="无法加载技能"
        description={error?.message}
        action={<Button onClick={retry}>重试</Button>}
      />
    ) : (
      <EmptyState
        title="没有匹配的技能"
        action={
          <Button variant="outline" onClick={clear}>
            清除筛选
          </Button>
        }
      />
    );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="全部技能"
        icon={<BookOpenText />}
        filters={<SkillListControls />}
        actions={
          <>
            <SkillListDisplay />
            <Tooltip content="创建技能">
              <Button variant="ghost" size="icon-sm" aria-label="创建技能" onClick={create}>
                <Plus />
              </Button>
            </Tooltip>
          </>
        }
      />
      {guide ? (
        <SkillListGuide onCreate={create} />
      ) : (
        <div
          className="min-h-0 flex-1"
          ref={panel}
          onScrollCapture={(event) => {
            if (
              event.target instanceof HTMLDivElement &&
              event.target.firstElementChild?.matches('[data-slot="table"]')
            ) {
              viewState.scrollTop = event.target.scrollTop;
            }
          }}
        >
          <CollectionList
            label="技能"
            rows={ids}
            getRowId={rowId}
            getRowLabel={rowLabel}
            columns={skillListColumns}
            visibleColumnIds={display.columns}
            sort={sort}
            onSortChange={sortBy}
            getRowMenu={menu}
            onOpen={onOpen}
            loading={loading}
            empty={empty}
          />
        </div>
      )}
      {dialog?.kind === 'create' && <CreateSkillDialog onCreated={created} onClose={close} />}
      {dialog?.kind === 'add' && (
        <SkillAddToAgentsDialog skillId={dialog.skillId} onClose={close} />
      )}
      {dialog?.kind === 'delete' && <DeleteSkillDialog skillId={dialog.skillId} onClose={close} />}
    </div>
  );
});
