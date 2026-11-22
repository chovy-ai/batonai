import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, SearchInput, Tooltip } from '@batonai/ui/components';
import { ListFilter, Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';

export const SkillListControls = observer(function SkillListControls() {
  const service = useService(IAgentService);
  const { display, query } = service.skills;
  const agentIds = display.filters.agentIds;
  const catalog = service.agents.catalog;
  const [searchOpen, setSearchOpen] = useState(false);
  const showSearch = usePersistCallback(() => setSearchOpen(true));
  const changeQuery = usePersistCallback((value: string) => service.setListQuery('skills', value));
  const changeFilter = usePersistCallback((id: string, checked: boolean) => {
    service.setListDisplay('skills', {
      ...display,
      filters: {
        agentIds: checked ? [...agentIds, id] : agentIds.filter((agentId) => agentId !== id),
      },
    });
  });
  const clear = usePersistCallback(() =>
    service.setListDisplay('skills', { ...display, filters: { agentIds: [] } }),
  );
  const filters = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'agents',
        type: 'submenu',
        label: '被谁使用',
        disabled: !catalog.length,
        items: catalog.map(({ agentId, name }) => ({
          id: agentId,
          label: name,
          type: 'checkbox',
          checked: agentIds.includes(agentId),
          onCheckedChange: (checked) => changeFilter(agentId, checked),
        })),
      },
      { id: 'clear', label: '清除筛选', disabled: !agentIds.length, onSelect: clear },
    ],
    [catalog, agentIds],
  );

  return (
    <div className="mr-auto flex min-w-0 items-center gap-2">
      <DropdownMenu
        items={filters}
        trigger={
          <Button
            variant={agentIds.length ? 'selected' : 'ghost'}
            size="icon-sm"
            aria-label={agentIds.length ? '筛选（已应用）' : '筛选'}
          >
            <ListFilter />
          </Button>
        }
      />
      {Boolean(agentIds.length) && (
        <Button size="xs" variant="ghost" onClick={clear}>
          清除筛选
        </Button>
      )}
      {searchOpen || query ? (
        <div className="w-40 min-w-0">
          <SearchInput
            shortcut
            autoFocus
            placeholder="搜索技能"
            aria-label="搜索技能"
            value={query}
            onValueChange={changeQuery}
          />
        </div>
      ) : (
        <Tooltip content="搜索技能">
          <Button variant="ghost" size="icon-sm" aria-label="搜索技能" onClick={showSearch}>
            <Search />
          </Button>
        </Tooltip>
      )}
    </div>
  );
});
