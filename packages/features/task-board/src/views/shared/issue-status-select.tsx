import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Select, TaskPill, TaskPropertyLabel } from '@batonai/ui/components';
import { memo, useMemo } from 'react';
import type { IssueStatus } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { statusBadgeVariant } from './issue-format';
import { IssueStatusIcon } from './issue-status-icon';

export interface IssueStatusSelectProps {
  readonly id?: string;
  readonly value: string;
  readonly statuses: readonly IssueStatus[];
  readonly onChange: (statusKey: string) => void;
  readonly size?: 'sm' | 'default';
  readonly appearance?: 'field' | 'toolbar' | 'tray' | 'pill' | 'inline';
  readonly pillBadge?: boolean | 'comfortable';
  readonly disabled?: boolean;
}

export const IssueStatusSelect = memo(function IssueStatusSelect({
  id,
  value,
  statuses,
  onChange,
  size = 'sm',
  appearance = 'field',
  pillBadge = false,
  disabled = false,
}: IssueStatusSelectProps) {
  const t = useTranslator(taskBoardMessages);
  const current = statuses.find((item) => item.key === value);
  const options = useMemo(
    () =>
      statuses.map((status) => ({
        value: status.key,
        label: status.name,
        icon: <IssueStatusIcon statusKey={status.key} category={status.category} />,
      })),
    [statuses],
  );
  const handleValueChange = usePersistCallback((next: string) => {
    onChange(next);
  });

  const selectedLabel = current ? (
    pillBadge ? (
      <TaskPill
        variant={statusBadgeVariant(current.key, current.category)}
        size={pillBadge === 'comfortable' ? 'property' : 'status'}
        label={current.name}
        dotColor={
          statusBadgeVariant(current.key, current.category) === 'warning'
            ? 'var(--baton-task-status-active)'
            : 'currentColor'
        }
      />
    ) : appearance === 'pill' ? (
      <TaskPropertyLabel
        label={current.name}
        icon={<IssueStatusIcon statusKey={current.key} category={current.category} />}
      />
    ) : (
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <IssueStatusIcon statusKey={current.key} category={current.category} />
        <span className="truncate">{current.name}</span>
      </span>
    )
  ) : undefined;

  return (
    <Select
      id={id}
      value={value}
      onValueChange={handleValueChange}
      options={options}
      size={size}
      appearance={appearance}
      disabled={disabled}
      aria-label={t('statusLabel')}
      selectedLabel={selectedLabel}
    />
  );
});
