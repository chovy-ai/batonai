import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, SearchInput } from '@batonai/ui/components';
import { ListFilter, Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { type AgentProvider, type AgentStatus, IAgentService } from '../../agent/agent.interface';
import { providers, statuses } from '../shared/agent-presentation';

const providerIds = Object.keys(providers) as AgentProvider[];
const statusIds = Object.keys(statuses) as AgentStatus[];

export const AgentListControls = observer(function AgentListControls() {
  const service = useService(IAgentService);
  const { display, query } = service.agents;
  const filtered = Boolean(display.filters.providers.length || display.filters.statuses.length);
  const [showSearch, setShowSearch] = useState(false);
  const changeQuery = usePersistCallback((value: string) => service.setListQuery('agents', value));
  const toggleProvider = usePersistCallback((id: AgentProvider, checked: boolean) => {
    const next = providerIds.filter((provider) =>
      provider === id ? checked : display.filters.providers.includes(provider),
    );
    service.setListDisplay('agents', {
      ...display,
      filters: { ...display.filters, providers: next },
    });
  });
  const toggleStatus = usePersistCallback((id: AgentStatus, checked: boolean) => {
    const next = statusIds.filter((status) =>
      status === id ? checked : display.filters.statuses.includes(status),
    );
    service.setListDisplay('agents', {
      ...display,
      filters: { ...display.filters, statuses: next },
    });
  });
  const clear = usePersistCallback(() =>
    service.setListDisplay('agents', { ...display, filters: { providers: [], statuses: [] } }),
  );
  const searchOpen = usePersistCallback(() => setShowSearch((previous) => !previous));
  const filterMenu = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'provider',
        type: 'submenu',
        label: 'Provider',
        items: providerIds.map((id) => ({
          id,
          label: providers[id].label,
          type: 'checkbox',
          checked: display.filters.providers.includes(id),
          onCheckedChange: (checked) => toggleProvider(id, checked),
        })),
      },
      {
        id: 'status',
        type: 'submenu',
        label: '状态',
        items: statusIds.map((id) => ({
          id,
          label: statuses[id].label,
          type: 'checkbox',
          checked: display.filters.statuses.includes(id),
          onCheckedChange: (checked) => toggleStatus(id, checked),
        })),
      },
      {
        id: 'clear',
        label: '清除筛选',
        onSelect: clear,
        disabled: !display.filters.providers.length && !display.filters.statuses.length,
      },
    ],
    [display.filters],
  );
  return (
    <>
      <DropdownMenu
        items={filterMenu}
        trigger={
          <Button
            variant={filtered ? 'selected' : 'ghost'}
            size="icon-sm"
            aria-label={filtered ? '筛选（已应用）' : '筛选'}
          >
            <ListFilter />
          </Button>
        }
      />
      {filtered && (
        <Button size="xs" variant="ghost" onClick={clear}>
          清除筛选
        </Button>
      )}
      {showSearch || query ? (
        <div className="w-40">
          <SearchInput
            shortcut
            autoFocus
            placeholder="搜索智能体"
            aria-label="搜索智能体"
            value={query}
            onValueChange={changeQuery}
          />
        </div>
      ) : (
        <Button variant="ghost" size="icon-sm" aria-label="搜索智能体" onClick={searchOpen}>
          <Search />
        </Button>
      )}
    </>
  );
});
