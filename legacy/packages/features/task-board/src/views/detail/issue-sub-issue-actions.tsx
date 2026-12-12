import { useTranslator } from '@batonai/ui';
import { Button, DropdownMenu, type MenuEntry } from '@batonai/ui/components';
import { Plus, SlidersHorizontal } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import { taskBoardMessages } from '../i18n';

export const IssueSubIssueActions = memo(function IssueSubIssueActions({
  compact,
  showCompleted,
  onShowCompleted,
  onAdd,
}: {
  readonly compact: boolean;
  readonly showCompleted: boolean;
  readonly onShowCompleted: (value: boolean) => void;
  readonly onAdd: () => void;
}) {
  const t = useTranslator(taskBoardMessages);
  const items: MenuEntry[] = useMemo(
    () => [
      {
        id: 'completed',
        type: 'checkbox',
        label: t('showCompletedSubIssues'),
        checked: showCompleted,
        onCheckedChange: onShowCompleted,
      },
    ],
    [showCompleted, onShowCompleted, t],
  );
  return (
    <div className={`flex items-center gap-1.5 ${compact ? 'translate-x-1' : ''}`}>
      {!compact && (
        <DropdownMenu
          items={items}
          align="end"
          width="compact"
          trigger={
            <Button size="icon-xs" variant="subtle" aria-label={t('displayOptions')}>
              <SlidersHorizontal size={14} aria-hidden="true" />
            </Button>
          }
        />
      )}
      <Button
        size={compact ? 'icon-2xs' : 'icon-xs'}
        variant="subtle"
        aria-label={t('addSubIssue')}
        onClick={onAdd}
      >
        <Plus aria-hidden="true" className={compact ? 'size-3.25' : 'size-3.5'} />
      </Button>
    </div>
  );
});
