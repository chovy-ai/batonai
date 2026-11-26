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
}

export const BoardKanbanView = observer(function BoardKanbanView({
  compactColumns = false,
  onOpenIssue,
  onPeekIssue,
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

  const handleQuickAdd = usePersistCallback(async (statusKey: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) {
      return;
    }
    await service.createIssue({
      title: trimmed,
      status: statusKey,
      projectId: board.projectId === 'all' ? undefined : board.projectId,
    });
  });

  const visibleColumns = isProjectView
    ? board.columns.filter((col) => col.issues.length > 0 || col.status.key !== 'backlog')
    : board.columns;

  return (
    <KanbanBoard
      density="compact"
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
          onQuickAdd={handleQuickAdd}
          onOpenIssue={onOpenIssue}
          onPeekIssue={onPeekIssue}
        />
      ))}
    </KanbanBoard>
  );
});
