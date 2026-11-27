import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  KanbanColumn,
  KanbanColumnContent,
  KanbanColumnFooter,
  KanbanColumnHeader,
  KanbanQuickAdd,
} from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import type { BoardColumn, IBoardModel, Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueStatusIcon } from '../shared/issue-status-icon';
import { BoardKanbanCard } from './board-kanban-card';

export interface BoardKanbanColumnProps {
  readonly column: BoardColumn;
  readonly board: IBoardModel;
  readonly projects: ReadonlyMap<string, Project>;
  readonly showProjectPill: boolean;
  readonly onToggleCollapsed: (statusKey: string) => void;
  readonly onToggleSelection: (issueId: string) => void;
  readonly onQuickAdd: (statusKey: string, title: string) => Promise<void>;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onPeekIssue: (issueId: string) => void;
}

export const BoardKanbanColumn = observer(function BoardKanbanColumn({
  column,
  board,
  projects,
  showProjectPill,
  onToggleCollapsed,
  onToggleSelection,
  onQuickAdd,
  onOpenIssue,
  onPeekIssue,
}: BoardKanbanColumnProps) {
  const t = useTranslator(taskBoardMessages);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const handleCollapsedChange = usePersistCallback(() => {
    onToggleCollapsed(column.status.key);
  });

  const handleToggleQuickAdd = usePersistCallback(() => {
    setQuickAddOpen((prev) => !prev);
  });

  const handleQuickAdd = usePersistCallback(async (title: string) => {
    await onQuickAdd(column.status.key, title);
    setQuickAddOpen(false);
  });

  return (
    <KanbanColumn
      columnId={column.status.key}
      title={column.status.name}
      count={column.count}
      collapsed={column.collapsed}
      onCollapsedChange={handleCollapsedChange}
      draggable={false}
    >
      <KanbanColumnHeader
        title={column.status.name}
        count={column.count}
        icon={
          <IssueStatusIcon
            statusKey={column.status.key}
            category={column.status.category}
            size={13}
          />
        }
        actions={
          <Button
            size="icon-2xs"
            variant="subtle"
            aria-label={t('newIssue')}
            onClick={handleToggleQuickAdd}
          >
            <Plus size={13} strokeWidth={1.85} aria-hidden="true" className="size-3.25" />
          </Button>
        }
        collapsible
      />

      <KanbanColumnContent isEmpty={column.issues.length === 0}>
        {column.issues.map((issue) => (
          <BoardKanbanCard
            key={issue.issueId}
            issue={issue}
            columnId={column.status.key}
            project={issue.projectId ? projects.get(issue.projectId) : undefined}
            showProjectPill={showProjectPill}
            agent={
              issue.assigneeKind === 'agent' && issue.assigneeId
                ? board.agents.get(issue.assigneeId)
                : undefined
            }
            progress={board.childProgressByIssueId.get(issue.issueId)}
            isUnread={board.unreadIssueIds.has(issue.issueId)}
            openMode={board.openMode}
            selected={board.selectedIds.has(issue.issueId)}
            selectionMode={board.selectedIds.size > 0}
            active={board.peekIssueId === issue.issueId}
            onToggleSelection={onToggleSelection}
            onPeekIssue={onPeekIssue}
            onOpenIssue={onOpenIssue}
          />
        ))}
      </KanbanColumnContent>

      {quickAddOpen && (
        <KanbanColumnFooter>
          <KanbanQuickAdd onSubmit={handleQuickAdd} />
        </KanbanColumnFooter>
      )}
    </KanbanColumn>
  );
});
