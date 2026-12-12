import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  DropdownMenu,
  type MenuEntry,
  TaskPill,
  TaskPropertyLabel,
} from '@batonai/ui/components';
import { Plus, Tag } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import type { IssueLabel } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueLabelChip } from './issue-label-chip';

export interface IssueLabelsFieldProps {
  readonly appearance?: 'inline' | 'pill';
  readonly removable?: boolean;
  readonly labels: readonly IssueLabel[];
  readonly availableLabels: readonly IssueLabel[];
  readonly onSetLabels: (labelIds: readonly string[]) => void;
}

export const IssueLabelsField = memo(function IssueLabelsField({
  labels,
  appearance = 'inline',
  removable = true,
  availableLabels,
  onSetLabels,
}: IssueLabelsFieldProps) {
  const t = useTranslator(taskBoardMessages);
  const selectedIds = useMemo(() => new Set(labels.map((label) => label.labelId)), [labels]);
  const remove = usePersistCallback((id: string) =>
    onSetLabels(labels.filter((label) => label.labelId !== id).map((label) => label.labelId)),
  );

  const items: MenuEntry[] = useMemo(
    () =>
      availableLabels.map((label) => ({
        id: label.labelId,
        type: 'checkbox',
        label: label.name,
        checked: selectedIds.has(label.labelId),
        onCheckedChange: (checked) => {
          const next = new Set(selectedIds);
          if (checked) {
            next.add(label.labelId);
          } else {
            next.delete(label.labelId);
          }
          onSetLabels([...next]);
        },
      })),
    [availableLabels, onSetLabels, selectedIds],
  );

  const labelBadges = labels.map((label) => (
    <TaskPill key={label.labelId} label={label.name} dotColor={label.color} outlined />
  ));

  if (availableLabels.length === 0 && appearance !== 'pill') {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {labelBadges.length > 0 ? (
          labelBadges
        ) : (
          <span className="text-caption text-muted-foreground">—</span>
        )}
      </div>
    );
  }

  if (appearance === 'inline' && removable && labels.length > 0) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {labels.map((label) => (
          <IssueLabelChip key={label.labelId} label={label} items={items} onRemove={remove} />
        ))}
      </div>
    );
  }

  return (
    <DropdownMenu
      align="end"
      width="compact"
      items={items}
      trigger={
        appearance === 'pill' ? (
          <Button
            size="property-pill"
            variant="property"
            aria-label={t('labelsLabel')}
            disabled={items.length === 0}
          >
            <TaskPropertyLabel
              icon={<Tag size={14} strokeWidth={1.8} aria-hidden="true" />}
              label={
                labels.length ? labels.map((label) => label.name).join(', ') : t('labelsLabel')
              }
            />
          </Button>
        ) : labels.length > 0 ? (
          <Button size="property-inline" variant="plain" aria-label={t('labelsLabel')}>
            <span className="flex flex-wrap items-center gap-1.5">{labelBadges}</span>
          </Button>
        ) : (
          <Button size="icon-xs" variant="ghost" aria-label={t('labelsLabel')}>
            <Plus size={12} aria-hidden="true" />
          </Button>
        )
      }
    />
  );
});
