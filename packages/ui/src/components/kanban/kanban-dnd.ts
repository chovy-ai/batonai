import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import { monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { autoScrollForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element';
import {
  attachClosestEdge,
  type Edge,
  extractClosestEdge,
} from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge';
import type {
  KanbanCardDragData,
  KanbanCardMoveEvent,
  KanbanCellDropData,
  KanbanColumnDragData,
  KanbanColumnMoveEvent,
  KanbanHorizontalEdge,
  KanbanSwimlaneDragData,
  KanbanSwimlaneMoveEvent,
  KanbanVerticalEdge,
} from './kanban-types';

const VERTICAL_EDGES: Edge[] = ['top', 'bottom'];
const HORIZONTAL_EDGES: Edge[] = ['left', 'right'];

export interface KanbanDropPayload {
  source: {
    data: Record<string | symbol, unknown>;
  };
  location: {
    current: {
      dropTargets: ReadonlyArray<{
        data: Record<string | symbol, unknown>;
      }>;
    };
  };
}

export function isCardDragData(
  data: Record<string | symbol, unknown> | undefined,
  boardId?: string,
): data is KanbanCardDragData {
  if (data?.kind !== 'kanban-card') {
    return false;
  }
  if (typeof data.itemId !== 'string' || typeof data.columnId !== 'string') {
    return false;
  }
  return boardId === undefined || data.boardId === boardId;
}

export function isColumnDragData(
  data: Record<string | symbol, unknown> | undefined,
  boardId?: string,
): data is KanbanColumnDragData {
  if (data?.kind !== 'kanban-column') {
    return false;
  }
  if (typeof data.columnId !== 'string') {
    return false;
  }
  return boardId === undefined || data.boardId === boardId;
}

export function isSwimlaneDragData(
  data: Record<string | symbol, unknown>,
  boardId: string,
): data is KanbanSwimlaneDragData {
  return (
    data.kind === 'kanban-swimlane' &&
    data.boardId === boardId &&
    typeof data.swimlaneId === 'string'
  );
}

export function extractSwimlaneMoveFromDrop(
  payload: KanbanDropPayload,
  boardId: string,
): KanbanSwimlaneMoveEvent | null {
  const source = payload.source.data;
  if (!isSwimlaneDragData(source, boardId)) {
    return null;
  }

  const destination = payload.location.current.dropTargets
    .map(({ data }) => data)
    .find((data) => isSwimlaneDragData(data, boardId));
  if (!destination || destination.swimlaneId === source.swimlaneId) {
    return null;
  }

  return {
    swimlaneId: source.swimlaneId,
    targetSwimlaneId: destination.swimlaneId,
    edge: extractVerticalEdge(destination) ?? 'bottom',
  };
}

export function isCellDropData(
  data: Record<string | symbol, unknown> | undefined,
  boardId?: string,
): data is KanbanCellDropData {
  if (data?.kind !== 'kanban-cell') {
    return false;
  }
  if (typeof data.columnId !== 'string') {
    return false;
  }
  return boardId === undefined || data.boardId === boardId;
}

export function createCardDropData(
  base: KanbanCardDragData,
  element: Element,
  input: Parameters<typeof attachClosestEdge>[1]['input'],
) {
  return attachClosestEdge(base, {
    element,
    input,
    allowedEdges: VERTICAL_EDGES,
  });
}

export function createColumnDropData(
  base: KanbanColumnDragData,
  element: Element,
  input: Parameters<typeof attachClosestEdge>[1]['input'],
) {
  return attachClosestEdge(base, {
    element,
    input,
    allowedEdges: HORIZONTAL_EDGES,
  });
}

export function extractVerticalEdge(
  data: Record<string | symbol, unknown>,
): KanbanVerticalEdge | null {
  const edge = extractClosestEdge(data);
  return edge === 'top' || edge === 'bottom' ? edge : null;
}

export function extractHorizontalEdge(
  data: Record<string | symbol, unknown>,
): KanbanHorizontalEdge | null {
  const edge = extractClosestEdge(data);
  return edge === 'left' || edge === 'right' ? edge : null;
}

/**
 * Extracts a typed card move event from a pragmatic-drag-and-drop drop payload.
 */
export function extractCardMoveFromDrop(
  payload: KanbanDropPayload,
  boardId: string,
): KanbanCardMoveEvent | null {
  const sourceData = payload.source.data;
  if (!isCardDragData(sourceData, boardId)) {
    return null;
  }

  let destinationCard: KanbanCardDragData | undefined;
  let destinationCell: KanbanCellDropData | undefined;

  for (const dropTarget of payload.location.current.dropTargets) {
    const data = dropTarget.data;
    if (!destinationCard && isCardDragData(data, boardId)) {
      destinationCard = data;
    } else if (!destinationCell && isCellDropData(data, boardId)) {
      destinationCell = data;
    }
  }

  if (!destinationCell || destinationCell.dropDisabled) {
    return null;
  }

  if (destinationCard && destinationCard.itemId === sourceData.itemId) {
    return null;
  }

  const edge = destinationCard ? (extractVerticalEdge(destinationCard) ?? 'bottom') : undefined;

  return {
    itemId: sourceData.itemId,
    fromColumnId: sourceData.columnId,
    toColumnId: destinationCell.columnId,
    fromSwimlaneId: sourceData.swimlaneId,
    toSwimlaneId: destinationCell.swimlaneId,
    targetItemId: destinationCard?.itemId,
    edge,
  };
}

/**
 * Extracts a typed column reorder event from a pragmatic-drag-and-drop drop payload.
 */
export function extractColumnMoveFromDrop(
  payload: KanbanDropPayload,
  boardId: string,
): KanbanColumnMoveEvent | null {
  const sourceData = payload.source.data;
  if (!isColumnDragData(sourceData, boardId)) {
    return null;
  }

  for (const dropTarget of payload.location.current.dropTargets) {
    const data = dropTarget.data;
    if (isColumnDragData(data, boardId) && data.columnId !== sourceData.columnId) {
      const edge = extractHorizontalEdge(data) ?? 'right';
      return {
        columnId: sourceData.columnId,
        targetColumnId: data.columnId,
        edge,
      };
    }
  }

  return null;
}

/**
 * Pure list reorder helper for applying card or column move events in upper layers or tests.
 */
export function reorderKanbanIds(
  ids: readonly string[],
  sourceId: string,
  targetId?: string,
  edge: KanbanVerticalEdge | KanbanHorizontalEdge = 'bottom',
): string[] {
  const withoutSource = ids.filter((id) => id !== sourceId);
  if (!targetId) {
    return [...withoutSource, sourceId];
  }

  const targetIndex = withoutSource.indexOf(targetId);
  if (targetIndex === -1) {
    return [...withoutSource, sourceId];
  }

  const insertAfter = edge === 'bottom' || edge === 'right';
  const nextIndex = insertAfter ? targetIndex + 1 : targetIndex;
  const next = [...withoutSource];
  next.splice(nextIndex, 0, sourceId);
  return next;
}

export interface KanbanBoardMonitorOptions {
  boardId: string;
  element: HTMLElement | null;
  onCardMove: (event: KanbanCardMoveEvent) => void;
  onColumnMove: (event: KanbanColumnMoveEvent) => void;
  onSwimlaneMove: (event: KanbanSwimlaneMoveEvent) => void;
}

export function bindKanbanBoardMonitor({
  boardId,
  element,
  onCardMove,
  onColumnMove,
  onSwimlaneMove,
}: KanbanBoardMonitorOptions): () => void {
  const isBoardDrag = ({ source }: { source: { data: Record<string | symbol, unknown> } }) =>
    isCardDragData(source.data, boardId) ||
    isColumnDragData(source.data, boardId) ||
    isSwimlaneDragData(source.data, boardId);

  const cleanups: Array<() => void> = [
    monitorForElements({
      canMonitor: isBoardDrag,
      onDrop: (payload) => {
        const cardMove = extractCardMoveFromDrop(payload, boardId);
        if (cardMove) {
          onCardMove(cardMove);
          return;
        }
        const columnMove = extractColumnMoveFromDrop(payload, boardId);
        if (columnMove) {
          onColumnMove(columnMove);
        }
        const swimlaneMove = extractSwimlaneMoveFromDrop(payload, boardId);
        if (swimlaneMove) {
          onSwimlaneMove(swimlaneMove);
        }
      },
    }),
  ];

  if (element) {
    cleanups.push(autoScrollForElements({ element, canScroll: isBoardDrag }));
  }

  return combine(...cleanups);
}
