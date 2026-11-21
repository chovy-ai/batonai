import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import { dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { autoScrollForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element';
import { type RefObject, useEffect, useState } from 'react';
import { useKanbanBoardContext } from './kanban-context';
import { isCardDragData } from './kanban-dnd';

interface UseKanbanCellDropOptions {
  elementRef: RefObject<HTMLDivElement | null>;
  boardId: string | undefined;
  columnId: string | undefined;
  swimlaneId: string | undefined;
  dropDisabled: boolean;
  dropDisabledMessage: string | undefined;
  enableAutoScroll: boolean;
}

export function useKanbanCellDrop({
  elementRef,
  boardId,
  columnId,
  swimlaneId,
  dropDisabled,
  dropDisabledMessage,
  enableAutoScroll,
}: UseKanbanCellDropOptions): { isDraggingOver: boolean } {
  const sortingDisabled = useKanbanBoardContext()?.cardSortingDisabled ?? false;
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  useEffect(() => {
    const element = elementRef.current;
    if (!element || !boardId || !columnId) {
      return;
    }

    const cleanupDropTarget = dropTargetForElements({
      element,
      canDrop: ({ source }) =>
        isCardDragData(source.data, boardId) &&
        (!sortingDisabled ||
          source.data.columnId !== columnId ||
          source.data.swimlaneId !== swimlaneId),
      getData: () => ({
        kind: 'kanban-cell',
        boardId,
        columnId,
        swimlaneId,
        dropDisabled,
        dropDisabledMessage,
      }),
      onDragEnter: () => setIsDraggingOver(true),
      onDragLeave: () => setIsDraggingOver(false),
      onDrop: () => setIsDraggingOver(false),
    });

    if (!enableAutoScroll) {
      return cleanupDropTarget;
    }

    return combine(
      cleanupDropTarget,
      autoScrollForElements({
        element,
        canScroll: ({ source }) => isCardDragData(source.data, boardId),
      }),
    );
  }, [
    boardId,
    columnId,
    dropDisabled,
    dropDisabledMessage,
    elementRef,
    enableAutoScroll,
    sortingDisabled,
    swimlaneId,
  ]);

  return { isDraggingOver };
}
