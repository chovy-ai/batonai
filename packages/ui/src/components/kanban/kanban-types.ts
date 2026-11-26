export type KanbanLayout = 'columns' | 'swimlanes';

export type KanbanDensity = 'default' | 'compact';

export type KanbanColumnWidth = 'default' | 'compact' | 'narrow';

export type KanbanVerticalEdge = 'top' | 'bottom';

export type KanbanHorizontalEdge = 'left' | 'right';

export type KanbanEdge = KanbanVerticalEdge | KanbanHorizontalEdge;

export type KanbanMoveDirection = 'up' | 'down' | 'left' | 'right';

export interface KanbanCardMoveEvent {
  itemId: string;
  fromColumnId: string;
  toColumnId: string;
  fromSwimlaneId?: string;
  toSwimlaneId?: string;
  targetItemId?: string;
  edge?: KanbanVerticalEdge;
}

export interface KanbanColumnMoveEvent {
  columnId: string;
  targetColumnId: string;
  edge: KanbanHorizontalEdge;
}

export interface KanbanSwimlaneMoveEvent {
  swimlaneId: string;
  targetSwimlaneId: string;
  edge: KanbanVerticalEdge;
}

export interface KanbanSwimlaneDragData {
  [key: string | symbol]: unknown;
  kind: 'kanban-swimlane';
  boardId: string;
  swimlaneId: string;
}

export interface KanbanCardDragData {
  [key: string | symbol]: unknown;
  kind: 'kanban-card';
  boardId: string;
  itemId: string;
  columnId: string;
  swimlaneId?: string;
}

export interface KanbanColumnDragData {
  [key: string | symbol]: unknown;
  kind: 'kanban-column';
  boardId: string;
  columnId: string;
}

export interface KanbanCellDropData {
  [key: string | symbol]: unknown;
  kind: 'kanban-cell';
  boardId: string;
  columnId: string;
  swimlaneId?: string;
  dropDisabled: boolean;
  dropDisabledMessage?: string;
}
