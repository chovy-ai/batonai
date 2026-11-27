import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { KanbanBoard, type KanbanCardMoveEvent } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { BoardKanbanColumn } from './board-kanban-column';

export interface BoardKanbanViewProps {
  readonly compactColumns?: boolean;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onPeekIssue: (issueId: string) => void;
  readonly onCreateIssueInStatus: (statusKey: string) => void;
}

export const BoardKanbanView = observer(function BoardKanbanView({
  compactColumns = false,
  onOpenIssue,
  onPeekIssue,
  onCreateIssueInStatus,
}: BoardKanbanViewProps) {
  const service = useService(ITaskBoardService);
  const { board, projects } = service;
  const isProjectView = board.projectId !== 'all';

  const handleCardMove = usePersistCallback((event: KanbanCardMoveEvent) => {
    const targetColumn = board.columns.find((col) => col.status.key === event.toColumnId);
    if (!targetColumn) {
      return;
    }
    const targetList = targetColumn.issues.filter((item) => item.issueId !== event.itemId);
    let targetIndex = targetList.length;
    if (event.targetItemId) {
      const idx = targetList.findIndex((item) => item.issueId === event.targetItemId);
      if (idx >= 0) {
        targetIndex = event.edge === 'bottom' ? idx + 1 : idx;
      }
    }
    void service.moveIssue(event.itemId, event.toColumnId, targetIndex);
  });

  const handleToggleCollapsed = usePersistCallback((statusKey: string) => {
    service.toggleColumnCollapsed(statusKey);
  });

  const handleToggleSelection = usePersistCallback((issueId: string) => {
    service.toggleIssueSelection(issueId);
  });

  const visibleColumns = board.columns.filter((col) => {
    if (col.collapsed) {
      return false;
    }
    if (isProjectView && col.issues.length === 0 && col.status.key === 'backlog') {
      return false;
    }
    return true;
  });

  return (
    <KanbanBoard
      density="compact"
      fitColumnCount={visibleColumns.length}
      columnWidth={compactColumns ? 'narrow' : 'compact'}
      columnDragDisabled
      cardSortingDisabled={board.sortBy !== 'position'}
      onCardMove={handleCardMove}
    >
      {visibleColumns.map((column) => (
        <BoardKanbanColumn
          key={column.status.key}
          column={column}
          board={board}
          projects={projects.projects}
          showProjectPill={!isProjectView}
          onToggleCollapsed={handleToggleCollapsed}
          onToggleSelection={handleToggleSelection}
          onCreateIssueInStatus={onCreateIssueInStatus}
          onOpenIssue={onOpenIssue}
          onPeekIssue={onPeekIssue}
        />
      ))}
    </KanbanBoard>
  );
});
