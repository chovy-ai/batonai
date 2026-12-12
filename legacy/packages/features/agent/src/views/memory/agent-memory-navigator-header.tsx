import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import {
  Badge,
  Button,
  CopyButton,
  DropdownMenu,
  type MenuEntry,
  SegmentedControl,
} from '@batonai/ui/components';
import { Ellipsis, Folder, List, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
export const AgentMemoryNavigatorHeader = observer(function AgentMemoryNavigatorHeader({
  agentId,
  view,
  onViewChange,
  onClear,
}: {
  agentId: string;
  view: string;
  onViewChange: (view: string) => void;
  onClear: () => void;
}) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const archived = Boolean(service.agent(agentId)?.archivedAt);
  const options = useMemo(
    () => [
      { value: 'list', label: t('memoryListView'), icon: <List /> },
      { value: 'tree', label: t('memoryTreeView'), icon: <Folder /> },
    ],
    [t],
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
  return (
    <header className="flex h-13 shrink-0 items-center gap-2 pl-4 pr-2.75">
      <h2 className="text-agent-memory-heading leading-6 font-semibold">{t('memoryTitle')}</h2>
      <Badge size="counter" variant="raised" className="relative top-px ml-0.25">
        {model?.entries.length ?? 0}
      </Badge>
      <span className="relative top-px ml-auto flex items-center">
        <SegmentedControl
          label={t('memoryNavigationMode')}
          size="icon"
          value={view}
          options={options}
          onValueChange={onViewChange}
        />
        <span className="ml-1.75 flex">
          <CopyButton
            size="icon-xs"
            value={model?.index?.root ?? ''}
            label={t('copyMemoryRootLabel')}
            copiedLabel={t('copiedMemoryRootLabel')}
            disabled={!model?.index?.root}
          />
        </span>
        {!archived && (
          <span className="ml-0.5 flex">
            <DropdownMenu
              items={menu}
              trigger={
                <Button size="icon-xs" variant="ghost" aria-label={t('moreMemoryActions')}>
                  <Ellipsis />
                </Button>
              }
            />
          </span>
        )}
      </span>
    </header>
  );
});
