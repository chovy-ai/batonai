import { useTranslator } from '@batonai/ui';
import { Badge, Button, DropdownMenu, type MenuEntry } from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import type { IssueLabel } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export interface IssueLabelsFieldProps {
  readonly labels: readonly IssueLabel[];
  readonly availableLabels: readonly IssueLabel[];
  readonly onSetLabels: (labelIds: readonly string[]) => void;
}

export const IssueLabelsField = memo(function IssueLabelsField({
  labels,
  availableLabels,
  onSetLabels,
}: IssueLabelsFieldProps) {
  const t = useTranslator(taskBoardMessages);
  const selectedIds = useMemo(() => new Set(labels.map((label) => label.labelId)), [labels]);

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
    <Badge
      key={label.labelId}
      variant="secondary"
      size="xs"
      className="h-4.75 gap-1.25 border-0 ring-shadow bg-card pl-1.75 pr-2.25 py-0 text-task-timer leading-3 text-subtle-foreground"
    >
      <span
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full"
        style={label.color ? { backgroundColor: label.color } : undefined}
      />
      <span>{label.name}</span>
    </Badge>
  ));

  if (availableLabels.length === 0) {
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

  return (
    <DropdownMenu
      align="end"
      width="compact"
      items={items}
      trigger={
        labels.length > 0 ? (
          <Button size="inline-compact" variant="ghost" aria-label={t('labelsLabel')}>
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
