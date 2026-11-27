import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AttentionDot, Button, SidebarTreeItem } from '@batonai/ui/components';
import { X } from '@batonai/ui/icons';
import { type MouseEvent, memo } from 'react';
import type { Issue, IssueStatusCategory } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueStatusIcon } from './issue-status-icon';

export interface WorkPanelPinnedItemProps {
  readonly issue: Issue;
  readonly category?: IssueStatusCategory;
  readonly isUnread?: boolean;
  readonly active?: boolean;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onUnpin: (issueId: string) => void;
}

export const WorkPanelPinnedItem = memo(function WorkPanelPinnedItem({
  issue,
  category,
  isUnread = false,
  active = false,
  onOpenIssue,
  onUnpin,
}: WorkPanelPinnedItemProps) {
  const t = useTranslator(taskBoardMessages);

  const handleOpen = usePersistCallback(() => {
    onOpenIssue(issue.issueId);
  });

  const handleUnpin = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onUnpin(issue.issueId);
  });

  return (
    <SidebarTreeItem
      label={issue.title}
      size="default"
      className="mt-px"
      icon={<IssueStatusIcon statusKey={issue.status} category={category} size={12} />}
      indicator={isUnread ? <AttentionDot tone="accent" /> : undefined}
      active={active}
      onClick={handleOpen}
      actions={
        <Button size="icon-xs" variant="ghost" aria-label={t('unpinIssue')} onClick={handleUnpin}>
          <X size={12} aria-hidden="true" />
        </Button>
      }
    />
  );
});
