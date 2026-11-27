import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Checkbox, SearchInput, Select, Separator, Switch } from '@batonai/ui/components';
import { Bot, KanbanPriorityIcon, User } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { memo, type ReactNode, useId, useMemo } from 'react';
import {
  type BoardAssigneeFilter,
  ITaskBoardService,
  type TaskPriority,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from '../shared/agent-provider-icon';
import { ALL_PRIORITIES, toKanbanPriority } from '../shared/issue-format';

const PRIORITY_KEY = {
  urgent: 'priorityUrgent',
  high: 'priorityHigh',
  medium: 'priorityMedium',
  low: 'priorityLow',
  none: 'priorityNone',
} as const satisfies Record<TaskPriority, string>;

const FilterCheckRow = memo(function FilterCheckRow({
  itemKey,
  checked,
  label,
  leading,
  onToggle,
}: {
  readonly itemKey: string;
  readonly checked: boolean;
  readonly label: string;
  readonly leading?: ReactNode;
  readonly onToggle: (key: string) => void;
}) {
  const id = useId();
  const handleCheckedChange = usePersistCallback(() => {
    onToggle(itemKey);
  });

  return (
    <div className="flex items-center gap-2 rounded-sm px-1 py-1 text-task-body text-foreground transition-colors hover:bg-muted">
      <Checkbox id={id} checked={checked} onCheckedChange={handleCheckedChange} />
      <label
        htmlFor={id}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 select-none"
      >
        {leading}
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </label>
    </div>
  );
});

export const BoardFilterContent = observer(function BoardFilterContent() {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;
  const activeOnlyId = useId();

  const hasFilters = board.activeFilterCount > 0 || board.query.trim().length > 0;

  const handleQueryChange = usePersistCallback((value: string) => service.setBoardQuery(value));
  const handleTogglePriority = usePersistCallback((key: string) => {
    service.toggleBoardPriority(key as TaskPriority);
  });
  const handleAssigneeChange = usePersistCallback((value: string) => {
    service.setBoardAssigneeFilter(value as BoardAssigneeFilter);
  });
  const handleToggleLabel = usePersistCallback((labelId: string) => {
    service.toggleBoardLabel(labelId);
  });
  const handleToggleActiveAgents = usePersistCallback((checked: boolean) => {
    service.setBoardOnlyActiveAgents(checked);
  });
  const handleClearFilters = usePersistCallback(() => {
    service.clearBoardFilters();
  });

  const assigneeOptions = useMemo(
    () => [
      { value: 'all', label: t('filterAllAssignees') },
      { value: 'unassigned', label: t('filterUnassigned') },
      {
        value: 'agents',
        label: t('filterAgentsOnly'),
        icon: <Bot size={14} aria-hidden="true" />,
      },
      {
        value: 'user:user',
        label: t('assigneeUser'),
        icon: <User size={14} aria-hidden="true" />,
      },
      ...board.orderedAgents.map((agent) => ({
        value: `agent:${agent.agentId}`,
        label: agent.name,
        icon: <AgentProviderIcon provider={agent.provider} size={14} />,
      })),
    ],
    [board.orderedAgents, t],
  );

  return (
    <div className="flex w-72 flex-col gap-3">
      <SearchInput
        value={board.query}
        onValueChange={handleQueryChange}
        placeholder={t('searchIssuesPlaceholder')}
        aria-label={t('searchIssuesLabel')}
        size="compact"
      />

      <div className="flex flex-col gap-1">
        <span className="px-1 text-micro font-semibold text-muted-foreground">
          {t('filterPriority')}
        </span>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
          {ALL_PRIORITIES.map((priority) => (
            <FilterCheckRow
              key={priority}
              itemKey={priority}
              checked={board.priorities.has(priority)}
              label={t(PRIORITY_KEY[priority])}
              leading={<KanbanPriorityIcon size={14} priority={toKanbanPriority(priority)} />}
              onToggle={handleTogglePriority}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span className="px-1 text-micro font-semibold text-muted-foreground">
          {t('filterAssignee')}
        </span>
        <Select
          value={board.assigneeFilter}
          onValueChange={handleAssigneeChange}
          options={assigneeOptions}
          size="sm"
          aria-label={t('filterAssignee')}
        />
      </div>

      {board.availableLabels.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="px-1 text-micro font-semibold text-muted-foreground">
            {t('filterLabel')}
          </span>
          <div className="flex max-h-36 flex-col gap-0.5 overflow-y-auto">
            {board.availableLabels.map((label) => (
              <FilterCheckRow
                key={label.labelId}
                itemKey={label.labelId}
                checked={board.labelIds.has(label.labelId)}
                label={label.name}
                leading={
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full bg-muted-foreground"
                    style={label.color ? { backgroundColor: label.color } : undefined}
                  />
                }
                onToggle={handleToggleLabel}
              />
            ))}
          </div>
        </div>
      )}

      <Separator tone="subtle" />

      <div className="flex items-center justify-between gap-2 px-1 text-task-body text-foreground">
        <label
          htmlFor={activeOnlyId}
          className="inline-flex cursor-pointer items-center gap-1.5 select-none"
        >
          <Bot size={14} aria-hidden="true" className="text-muted-foreground" />
          <span>{t('onlyActiveAgents')}</span>
        </label>
        <Switch
          id={activeOnlyId}
          size="compact"
          checked={board.onlyActiveAgents}
          onCheckedChange={handleToggleActiveAgents}
        />
      </div>

      {hasFilters && (
        <div className="flex justify-end pt-0.5">
          <Button size="compact" variant="ghost" onClick={handleClearFilters}>
            {t('clearFilters')}
          </Button>
        </div>
      )}
    </div>
  );
});
