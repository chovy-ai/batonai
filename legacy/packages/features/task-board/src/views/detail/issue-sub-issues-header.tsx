import { useTranslator } from '@batonai/ui';
import { Button, ProgressRing } from '@batonai/ui/components';
import { ChevronDown, ChevronRight } from '@batonai/ui/icons';
import { memo } from 'react';
import { taskBoardMessages } from '../i18n';
import { IssueSubIssueActions } from './issue-sub-issue-actions';

export const IssueSubIssuesHeader = memo(function IssueSubIssuesHeader({
  compact,
  expanded,
  completedCount,
  total,
  showCompleted,
  onToggle,
  onShowCompleted,
  onAdd,
}: {
  readonly compact: boolean;
  readonly expanded: boolean;
  readonly completedCount: number;
  readonly total: number;
  readonly showCompleted: boolean;
  readonly onToggle: () => void;
  readonly onShowCompleted: (value: boolean) => void;
  readonly onAdd: () => void;
}) {
  const t = useTranslator(taskBoardMessages);
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return (
    <header
      className={
        compact
          ? 'flex h-7.5 items-center justify-between gap-2 rounded-(--baton-radius-stream-control) bg-attachment px-2.5 ring-shadow'
          : 'flex h-6.5 items-center justify-between gap-2'
      }
    >
      <div className={`flex items-center ${compact ? 'gap-1.75' : 'gap-2.5'}`}>
        <Button size="property-inline" variant="subtle" aria-expanded={expanded} onClick={onToggle}>
          <Chevron aria-hidden="true" className={compact ? 'size-3' : 'size-3.25'} />
          <span
            className={
              compact
                ? 'text-task-property font-medium text-foreground'
                : 'text-task-body font-semibold text-foreground'
            }
          >
            {t('subIssuesSection')}
          </span>
        </Button>
        {total > 0 && (
          <span
            className={
              compact
                ? 'inline-flex'
                : 'inline-flex h-5 min-w-12.5 items-center justify-center rounded-full bg-muted px-1.5 ring-shadow-divider'
            }
          >
            <ProgressRing
              completed={completedCount}
              total={total}
              size={12}
              showText
              density="compact"
              className={compact ? 'gap-1.25' : undefined}
            />
          </span>
        )}
      </div>
      <IssueSubIssueActions
        compact={compact}
        showCompleted={showCompleted}
        onShowCompleted={onShowCompleted}
        onAdd={onAdd}
      />
    </header>
  );
});
