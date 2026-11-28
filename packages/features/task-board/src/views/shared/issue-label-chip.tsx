import { usePersistCallback, useTranslator } from '@batonai/ui';
import { DropdownMenu, FilterChip, type MenuEntry } from '@batonai/ui/components';
import { memo } from 'react';
import type { IssueLabel } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export const IssueLabelChip = memo(function IssueLabelChip({
  label,
  items,
  onRemove,
}: {
  readonly label: IssueLabel;
  readonly items: readonly MenuEntry[];
  readonly onRemove: (id: string) => void;
}) {
  const t = useTranslator(taskBoardMessages);
  const remove = usePersistCallback(() => onRemove(label.labelId));
  return (
    <DropdownMenu
      align="end"
      width="compact"
      items={items}
      trigger={
        <FilterChip
          size="task-label"
          active
          label={label.name}
          aria-label={t('labelsLabel')}
          icon={
            <span
              aria-hidden="true"
              className="block size-(--baton-task-label-dot-size) rounded-full"
              style={{ backgroundColor: label.color }}
            />
          }
          onClear={remove}
        />
      }
    />
  );
});
