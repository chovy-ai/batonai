import {
  type ComponentProps,
  type CSSProperties,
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
import { bindKanbanBoardMonitor } from './kanban-dnd';
import type {
  KanbanCardMoveEvent,
  KanbanColumnMoveEvent,
  KanbanColumnWidth,
  KanbanDensity,
  KanbanLayout,
  KanbanSwimlaneMoveEvent,
} from './kanban-types';

const DROP_HIGHLIGHT_DURATION_MS = 1200;

export interface KanbanBoardProps extends Omit<ComponentProps<'div'>, 'children'> {
  layout?: KanbanLayout;
  density?: KanbanDensity;
  columnWidth?: KanbanColumnWidth;
  /** Fill available desktop width using equal, whole-pixel columns. */
  fitColumnCount?: number;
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
  density = 'default',
  columnWidth = 'default',
  fitColumnCount,
  style,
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

  useEffect(
    () =>
      bindKanbanBoardMonitor({
        boardId,
        element: scrollRef.current,
        onCardMove: handleCardMove,
        onColumnMove: handleColumnMove,
        onSwimlaneMove: handleSwimlaneMove,
      }),
    [boardId],
  );

  const contextValue = useMemo(
    () => ({
      boardId,
      layout,
      density,
      columnWidth,
      fitColumnCount,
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
      columnWidth,
      fitColumnCount,
      density,
      dragDisabled,
      hoveredCollapsedColumnId,
      lastDroppedItemId,
      layout,
      onColumnMove,
      swimlaneDragDisabled,
    ],
  );

  const boardStyle = useMemo(
    () =>
      ({
        ...style,
        ...(fitColumnCount === undefined
          ? {}
          : { '--baton-kanban-column-count': Math.max(1, fitColumnCount) }),
      }) as CSSProperties,
    [style, fitColumnCount],
  );

  return (
    <KanbanBoardProvider value={contextValue}>
      <div
        {...props}
        ref={scrollRef}
        style={boardStyle}
        data-slot="kanban-board"
        data-layout={layout}
        data-density={density}
        className={cn(
          'baton-scrollbar relative flex h-full w-full min-w-0 bg-kanban antialiased overscroll-x-contain outline-none focus-visible:ring-shadow-task-selection',
          layout === 'swimlanes'
            ? 'flex-col overflow-auto pt-4'
            : density === 'compact'
              ? 'subpixel-antialiased @container/board flex-row items-stretch gap-3 overflow-x-auto overflow-y-hidden px-4 py-3'
              : 'flex-row items-stretch gap-4 overflow-x-auto overflow-y-hidden p-2',
          className,
        )}
      >
        <TooltipProvider>{children}</TooltipProvider>
      </div>
    </KanbanBoardProvider>
  );
});
