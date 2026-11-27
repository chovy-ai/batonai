import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry, SearchInput } from '@batonai/ui/components';
import { CaretDown, X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { ITaskBoardService, type TaskPriority } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from '../shared/agent-provider-icon';
import { ALL_PRIORITIES } from '../shared/issue-format';
import { BoardViewControls } from './board-view-controls';

const PRIORITY_KEY = {
  urgent: 'priorityUrgent',
  high: 'priorityHigh',
  medium: 'priorityMedium',
  low: 'priorityLow',
  none: 'priorityNone',
} as const satisfies Record<TaskPriority, string>;

export const BoardToolbar = observer(function BoardToolbar() {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;

  const selectedPrioritiesKey = [...board.priorities].sort().join(',');
  const priorityItems: MenuEntry[] = useMemo(() => {
    const selected = new Set(selectedPrioritiesKey ? selectedPrioritiesKey.split(',') : []);
    return ALL_PRIORITIES.map((priority) => ({
      id: priority,
      type: 'checkbox',
      label: t(PRIORITY_KEY[priority]),
      checked: selected.has(priority),
      onCheckedChange: () => service.toggleBoardPriority(priority),
    }));
  }, [selectedPrioritiesKey, service, t]);

  const assigneeItems: MenuEntry[] = useMemo(
    () => [
      {
        id: 'all',
        type: 'checkbox',
        label: t('filterAllAssignees'),
        checked: board.assigneeFilter === 'all',
        onCheckedChange: () => service.setBoardAssigneeFilter('all'),
      },
      {
        id: 'unassigned',
        type: 'checkbox',
        label: t('filterUnassigned'),
        checked: board.assigneeFilter === 'unassigned',
        onCheckedChange: () => service.setBoardAssigneeFilter('unassigned'),
      },
      {
        id: 'agents',
        type: 'checkbox',
        label: t('filterAgentsOnly'),
        checked: board.assigneeFilter === 'agents',
        onCheckedChange: () => service.setBoardAssigneeFilter('agents'),
      },
      {
        id: 'user:user',
        type: 'checkbox',
        label: t('assigneeUser'),
        checked: board.assigneeFilter === 'user:user',
        onCheckedChange: () => service.setBoardAssigneeFilter('user:user'),
      },
      ...board.orderedAgents.map((agent) => ({
        id: `agent:${agent.agentId}`,
        type: 'checkbox' as const,
        label: agent.name,
        icon: <AgentProviderIcon provider={agent.provider} size={13} />,
        checked: board.assigneeFilter === `agent:${agent.agentId}`,
        onCheckedChange: () => service.setBoardAssigneeFilter(`agent:${agent.agentId}`),
      })),
      { id: 'sep-active', type: 'separator' },
      {
        id: 'only-active',
        type: 'checkbox',
        label: t('onlyActiveAgents'),
        checked: board.onlyActiveAgents,
        onCheckedChange: () => service.setBoardOnlyActiveAgents(!board.onlyActiveAgents),
      },
    ],
    [board.assigneeFilter, board.onlyActiveAgents, board.orderedAgents, service, t],
  );

  const selectedLabelsKey = [...board.labelIds].sort().join(',');
  const labelItems: MenuEntry[] = useMemo(() => {
    const selected = new Set(selectedLabelsKey ? selectedLabelsKey.split(',') : []);
    return board.availableLabels.map((label) => ({
      id: label.labelId,
      type: 'checkbox',
      label: label.name,
      checked: selected.has(label.labelId),
      onCheckedChange: () => service.toggleBoardLabel(label.labelId),
    }));
  }, [board.availableLabels, selectedLabelsKey, service]);

  const handleQueryChange = usePersistCallback((value: string) => service.setBoardQuery(value));
  const handleDisableActiveAgents = usePersistCallback(() =>
    service.setBoardOnlyActiveAgents(false),
  );

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <div className="mr-0.5 w-43 max-w-full">
          <SearchInput
            value={board.query}
            onValueChange={handleQueryChange}
            placeholder={t('searchIssuesPlaceholder')}
            aria-label={t('searchIssuesLabel')}
            size="compact"
          />
        </div>

        <DropdownMenu
          width="compact"
          items={priorityItems}
          trigger={
            <Button size="toolbar" variant={board.priorities.size > 0 ? 'selected' : 'outline'}>
              <span className="text-micro">
                {t('filterPriority')}
                {board.priorities.size > 0 ? ` (${board.priorities.size})` : ''}
              </span>
              <CaretDown size={8} aria-hidden="true" className="size-2" />
            </Button>
          }
        />

        <DropdownMenu
          width="compact"
          items={assigneeItems}
          trigger={
            <Button
              size="toolbar"
              variant={board.assigneeFilter !== 'all' ? 'selected' : 'outline'}
            >
              <span className="text-micro">{t('filterAssignee')}</span>
              <CaretDown size={8} aria-hidden="true" className="size-2" />
            </Button>
          }
        />

        <DropdownMenu
          width="compact"
          items={labelItems}
          trigger={
            <Button size="toolbar" variant={board.labelIds.size > 0 ? 'selected' : 'outline'}>
              <span className="text-micro">
                {t('filterLabel')}
                {board.labelIds.size > 0 ? ` (${board.labelIds.size})` : ''}
              </span>
              <CaretDown size={8} aria-hidden="true" className="size-2" />
            </Button>
          }
        />

        {board.onlyActiveAgents && (
          <Button size="toolbar" variant="selected" onClick={handleDisableActiveAgents}>
            <span className="text-micro">{t('agentActivePill')}</span>
            <X size={11} aria-hidden="true" />
          </Button>
        )}
      </div>

      <BoardViewControls />
    </div>
  );
});
