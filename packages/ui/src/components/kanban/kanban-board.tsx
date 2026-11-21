import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import { monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { autoScrollForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element';
import {
  type ComponentProps,
  memo,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { KanbanBoardProvider } from './kanban-context';
import {
  extractCardMoveFromDrop,
  extractColumnMoveFromDrop,
  extractSwimlaneMoveFromDrop,
  isCardDragData,
  isColumnDragData,
  isSwimlaneDragData,
} from './kanban-dnd';
import type {
  KanbanCardMoveEvent,
  KanbanColumnMoveEvent,
  KanbanLayout,
  KanbanSwimlaneMoveEvent,
} from './kanban-types';

const DROP_HIGHLIGHT_DURATION_MS = 1200;

export interface KanbanBoardProps extends Omit<ComponentProps<'div'>, 'children'> {
  layout?: KanbanLayout;
  dragDisabled?: boolean;
  columnDragDisabled?: boolean;
  cardSortingDisabled?: boolean;
  onCardMove?: (event: KanbanCardMoveEvent) => void;
  onColumnMove?: (event: KanbanColumnMoveEvent) => void;
  onSwimlaneMove?: (event: KanbanSwimlaneMoveEvent) => void;
  children: ReactNode;
}

export const KanbanBoard = memo(function KanbanBoard({
  layout = 'columns',
  dragDisabled = false,
  columnDragDisabled = false,
  cardSortingDisabled = false,
  onCardMove,
  onColumnMove,
  onSwimlaneMove,
  className,
  children,
  ...props
}: KanbanBoardProps) {
  const boardId = useId();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const [lastDroppedItemId, setLastDroppedItemId] = useState<string | null>(null);
  const [hoveredCollapsedColumnId, setHoveredCollapsedColumnId] = useState<string | null>(null);

  const flashDroppedItem = usePersistCallback((itemId: string) => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    setLastDroppedItemId(itemId);
    highlightTimerRef.current = window.setTimeout(() => {
      setLastDroppedItemId(null);
      highlightTimerRef.current = null;
    }, DROP_HIGHLIGHT_DURATION_MS);
  });

  const handleCardMove = usePersistCallback((event: KanbanCardMoveEvent) => {
    if (dragDisabled || !onCardMove) {
      return;
    }
    if (
      cardSortingDisabled &&
      event.fromColumnId === event.toColumnId &&
      event.fromSwimlaneId === event.toSwimlaneId
    ) {
      return;
    }
    onCardMove(
      cardSortingDisabled ? { ...event, targetItemId: undefined, edge: undefined } : event,
    );
    flashDroppedItem(event.itemId);
  });

  const handleColumnMove = usePersistCallback((event: KanbanColumnMoveEvent) => {
    if (!dragDisabled && !columnDragDisabled) {
      onColumnMove?.(event);
    }
  });

  const handleSwimlaneMove = usePersistCallback((event: KanbanSwimlaneMoveEvent) => {
    if (!dragDisabled) {
      onSwimlaneMove?.(event);
    }
  });

  const swimlaneDragDisabled = dragDisabled || !onSwimlaneMove;

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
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
            handleCardMove(cardMove);
            return;
          }
          const columnMove = extractColumnMoveFromDrop(payload, boardId);
          if (columnMove) {
            handleColumnMove(columnMove);
          }
          const swimlaneMove = extractSwimlaneMoveFromDrop(payload, boardId);
          if (swimlaneMove) {
            handleSwimlaneMove(swimlaneMove);
          }
        },
      }),
    ];

    if (element) {
      cleanups.push(
        autoScrollForElements({
          element,
          canScroll: isBoardDrag,
        }),
      );
    }

    return combine(...cleanups);
  }, [boardId]);

  const contextValue = useMemo(
    () => ({
      boardId,
      layout,
      dragDisabled,
      cardSortingDisabled,
      columnDragDisabled: dragDisabled || columnDragDisabled || !onColumnMove,
      swimlaneDragDisabled,
      lastDroppedItemId,
      hoveredCollapsedColumnId,
      setHoveredCollapsedColumnId,
    }),
    [
      boardId,
      cardSortingDisabled,
      columnDragDisabled,
      dragDisabled,
      hoveredCollapsedColumnId,
      lastDroppedItemId,
      layout,
      onColumnMove,
      swimlaneDragDisabled,
    ],
  );

  return (
    <KanbanBoardProvider value={contextValue}>
      <div
        {...props}
        ref={scrollRef}
        data-slot="kanban-board"
        data-layout={layout}
        className={cn(
          'baton-scrollbar relative flex h-full w-full min-w-0 bg-kanban font-kanban antialiased overscroll-x-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
          layout === 'swimlanes'
            ? 'flex-col overflow-auto pt-4'
            : 'flex-row items-stretch gap-4 overflow-x-auto overflow-y-hidden p-2',
          className,
        )}
      >
        <TooltipProvider>{children}</TooltipProvider>
      </div>
    </KanbanBoardProvider>
  );
});
