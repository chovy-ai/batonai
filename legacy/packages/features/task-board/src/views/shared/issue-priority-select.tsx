import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Select, TaskPill, TaskPropertyLabel } from '@batonai/ui/components';
import { KanbanPriorityIcon } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import type { TaskPriority } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { ALL_PRIORITIES, priorityBadgeVariant, toKanbanPriority } from './issue-format';

export interface IssuePrioritySelectProps {
  readonly id?: string;
  readonly value: TaskPriority;
  readonly onChange: (priority: TaskPriority) => void;
  readonly size?: 'sm' | 'default';
  readonly appearance?: 'field' | 'toolbar' | 'tray' | 'pill' | 'inline';
  readonly pillBadge?: boolean;
  readonly disabled?: boolean;
}

const PRIORITY_MESSAGE_KEY = {
  urgent: 'priorityUrgent',
  high: 'priorityHigh',
  medium: 'priorityMedium',
  low: 'priorityLow',
  none: 'priorityNone',
} as const;

export const IssuePrioritySelect = memo(function IssuePrioritySelect({
  id,
  value,
  onChange,
  size = 'sm',
  appearance = 'field',
  pillBadge = false,
  disabled = false,
}: IssuePrioritySelectProps) {
  const t = useTranslator(taskBoardMessages);
  const options = useMemo(
    () =>
      ALL_PRIORITIES.map((priority) => ({
        value: priority,
        label: t(PRIORITY_MESSAGE_KEY[priority]),
        icon: <KanbanPriorityIcon priority={toKanbanPriority(priority)} />,
      })),
    [t],
  );
  const handleValueChange = usePersistCallback((next: string) => {
    if (ALL_PRIORITIES.includes(next as TaskPriority)) {
      onChange(next as TaskPriority);
    }
  });

  const labelText = t(PRIORITY_MESSAGE_KEY[value]);
  const selectedLabel = pillBadge ? (
    <TaskPill
      variant={priorityBadgeVariant(value)}
      size="actor"
      label={labelText}
      icon={<KanbanPriorityIcon priority={toKanbanPriority(value)} size={14} />}
    />
  ) : appearance === 'pill' ? (
    <TaskPropertyLabel
      label={labelText}
      icon={<KanbanPriorityIcon priority={toKanbanPriority(value)} size={14} />}
    />
  ) : (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <KanbanPriorityIcon priority={toKanbanPriority(value)} size={14} />
      <span
        className={
          appearance === 'inline' ? 'truncate text-label font-medium text-foreground' : 'truncate'
        }
      >
        {labelText}
      </span>
    </span>
  );

  return (
    <Select
      id={id}
      value={value}
      onValueChange={handleValueChange}
      options={options}
      size={size}
      appearance={appearance}
      disabled={disabled}
      aria-label={t('priorityLabel')}
      selectedLabel={selectedLabel}
    />
  );
});
