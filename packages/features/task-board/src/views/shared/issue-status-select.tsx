import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Select } from '@batonai/ui/components';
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
      <Badge
        variant={statusBadgeVariant(current.key, current.category)}
        size="xs"
        className={
          pillBadge === 'comfortable'
            ? 'h-5.25 gap-1.25 border-0 pl-2 pr-2.5 py-0 text-task-meta leading-3.5'
            : 'h-5 gap-1.25 border-0 pl-2 pr-2.5 py-0 leading-3.5'
        }
      >
        <span
          aria-hidden="true"
          className={`size-1.5 shrink-0 rounded-full ${statusBadgeVariant(current.key, current.category) === 'warning' ? 'bg-task-status-active' : 'bg-current'}`}
        />
        <span className="truncate">{current.name}</span>
      </Badge>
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
