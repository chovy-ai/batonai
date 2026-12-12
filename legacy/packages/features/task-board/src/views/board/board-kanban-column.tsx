import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  DropdownMenu,
  KanbanColumn,
  KanbanColumnContent,
  KanbanColumnHeader,
  type MenuEntry,
  Tooltip,
} from '@batonai/ui/components';
import { Ellipsis, EyeOff, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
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
  readonly onCreateIssueInStatus: (statusKey: string) => void;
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
  onCreateIssueInStatus,
  onOpenIssue,
  onPeekIssue,
}: BoardKanbanColumnProps) {
  const t = useTranslator(taskBoardMessages);
  const statusKey = column.status.key;

  const handleCreateInStatus = usePersistCallback(() => {
    onCreateIssueInStatus(statusKey);
  });

  const columnMenuItems: MenuEntry[] = useMemo(
    () => [
      {
        id: 'hide-column',
        label: t('hideColumn'),
        icon: <EyeOff size={14} aria-hidden="true" />,
        onSelect: () => onToggleCollapsed(statusKey),
      },
      {
        id: 'new-issue',
        label: t('newIssue'),
        icon: <Plus size={14} aria-hidden="true" />,
        onSelect: () => onCreateIssueInStatus(statusKey),
      },
    ],
    [onCreateIssueInStatus, onToggleCollapsed, statusKey, t],
  );

  return (
    <KanbanColumn
      columnId={statusKey}
      title={column.status.name}
      count={column.count}
      draggable={false}
    >
      <KanbanColumnHeader
        title={column.status.name}
        count={column.count}
        icon={<IssueStatusIcon statusKey={statusKey} category={column.status.category} size={14} />}
        actions={
          <div className="flex items-center gap-0.5">
            <DropdownMenu
              align="end"
              width="compact"
              items={columnMenuItems}
              trigger={
                <Button size="icon-xs" variant="subtle" aria-label={t('columnActions')}>
                  <Ellipsis size={14} aria-hidden="true" className="size-3.5" />
                </Button>
              }
            />
            <Tooltip content={t('newIssue')}>
              <Button
                size="icon-xs"
                variant="subtle"
                aria-label={t('newIssue')}
                onClick={handleCreateInStatus}
              >
                <Plus size={14} aria-hidden="true" className="size-3.5" />
              </Button>
            </Tooltip>
          </div>
        }
        collapsible={false}
      />

      <KanbanColumnContent isEmpty={column.issues.length === 0}>
        {column.issues.map((issue) => (
          <BoardKanbanCard
            key={issue.issueId}
            issue={issue}
            columnId={statusKey}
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
    </KanbanColumn>
  );
});
