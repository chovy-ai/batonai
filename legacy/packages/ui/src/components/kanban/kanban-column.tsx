import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import {
  draggable,
  dropTargetForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import {
  type ComponentProps,
  memo,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { KanbanColumnProvider, useKanbanBoardContext } from './kanban-context';
import { createColumnDropData, extractHorizontalEdge, isColumnDragData } from './kanban-dnd';
import { KanbanDropIndicator } from './kanban-drop-indicator';
import type { KanbanHorizontalEdge } from './kanban-types';

export interface KanbanColumnProps extends Omit<ComponentProps<'section'>, 'children'> {
  columnId: string;
  title?: string;
  count?: number;
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  dropDisabled?: boolean;
  dropDisabledMessage?: string;
  draggable?: boolean;
  wipExceeded?: boolean;
  children: ReactNode;
}

function getColumnSizeClass(
  collapsed: boolean,
  isSwimlaneHeader: boolean,
  columnWidth: 'default' | 'compact' | 'narrow',
  isCompact: boolean,
  fitColumns: boolean,
): string {
  if (collapsed) {
    return isSwimlaneHeader ? 'w-12 self-stretch items-center justify-center' : 'w-11 items-center';
  }
  const widthClass =
    columnWidth === 'narrow'
      ? 'w-[253px] grow [--baton-kanban-min-column:253px]'
      : columnWidth === 'compact'
        ? 'w-[265px] grow [--baton-kanban-min-column:265px]'
        : 'w-70';
  return cn(
    fitColumns ? 'task-kanban-column-fit' : widthClass,
    columnWidth === 'narrow'
      ? '[--baton-kanban-min-column:253px]'
      : '[--baton-kanban-min-column:265px]',
    isCompact ? 'px-2 pb-2' : 'px-3 py-2',
  );
}

export const KanbanColumn = memo(function KanbanColumn({
  columnId,
  title,
  count,
  collapsed: controlledCollapsed,
  defaultCollapsed = false,
  onCollapsedChange,
  dropDisabled = false,
  dropDisabledMessage,
  draggable: isDraggableProp = true,
  wipExceeded = false,
  className,
  children,
  ...props
}: KanbanColumnProps) {
  const board = useKanbanBoardContext();
  const columnRef = useRef<HTMLElement | null>(null);
  const dragHandleRef = useRef<HTMLElement | null>(null);
  const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);
  const [isDragging, setIsDragging] = useState(false);
  const [closestEdge, setClosestEdge] = useState<KanbanHorizontalEdge | null>(null);

  const collapsed = controlledCollapsed ?? internalCollapsed;
  const isSwimlaneHeader = board?.layout === 'swimlanes';
  const isCompact = board?.density === 'compact';
  const columnWidth = board?.columnWidth ?? 'default';
  const canDragColumn = isDraggableProp && !board?.columnDragDisabled;

  const setCollapsed = usePersistCallback((next: boolean) => {
    if (controlledCollapsed === undefined) {
      setInternalCollapsed(next);
    }
    onCollapsedChange?.(next);
  });

  useEffect(() => {
    const element = columnRef.current;
    const boardId = board?.boardId;
    if (!element || !boardId) {
      return;
    }

    const handle = collapsed ? undefined : (dragHandleRef.current ?? undefined);
    return combine(
      canDragColumn
        ? draggable({
            element,
            dragHandle: handle,
            getInitialData: () => ({ kind: 'kanban-column', boardId, columnId }),
            onDragStart: () => setIsDragging(true),
            onDrop: () => setIsDragging(false),
          })
        : () => undefined,
      dropTargetForElements({
        element,
        canDrop: ({ source }) =>
          isColumnDragData(source.data, boardId) && source.data.columnId !== columnId,
        getData: ({ input }) =>
          createColumnDropData({ kind: 'kanban-column', boardId, columnId }, element, input),
        onDragEnter: ({ self }) => setClosestEdge(extractHorizontalEdge(self.data)),
        onDrag: ({ self }) => setClosestEdge(extractHorizontalEdge(self.data)),
        onDragLeave: () => setClosestEdge(null),
        onDrop: () => setClosestEdge(null),
      }),
    );
  }, [board?.boardId, canDragColumn, columnId, collapsed]);

  const isCollapsedSyncedHover = collapsed && board?.hoveredCollapsedColumnId === columnId;

  const handleMouseEnter = usePersistCallback(() => {
    if (collapsed) {
      board?.setHoveredCollapsedColumnId(columnId);
    }
  });

  const handleMouseLeave = usePersistCallback(() => {
    if (board?.hoveredCollapsedColumnId === columnId) {
      board.setHoveredCollapsedColumnId(null);
    }
  });

  const contextValue = useMemo(
    () => ({
      columnId,
      title,
      count,
      collapsed,
      dropDisabled,
      dropDisabledMessage,
      draggable: canDragColumn,
      dragHandleRef,
      onCollapsedChange: setCollapsed,
    }),
    [canDragColumn, collapsed, columnId, count, dropDisabled, dropDisabledMessage, title],
  );

  return (
    <KanbanColumnProvider value={contextValue}>
      <section
        {...props}
        ref={columnRef}
        aria-label={props['aria-label'] ?? title}
        data-slot="kanban-column"
        data-column-id={columnId}
        data-collapsed={collapsed ? 'true' : undefined}
        data-dragging={isDragging ? 'true' : undefined}
        data-wip-exceeded={wipExceeded ? 'true' : undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={cn(
          'group/kanban-column relative flex shrink-0 flex-col rounded-lg bg-kanban-column ring-shadow motion-safe:transition-colors',
          getColumnSizeClass(
            collapsed,
            isSwimlaneHeader,
            columnWidth,
            isCompact,
            board?.fitColumnCount !== undefined,
          ),
          isCollapsedSyncedHover && 'bg-selection',
          isDragging && 'opacity-50 shadow-floating',
          className,
        )}
      >
        <KanbanDropIndicator edge={closestEdge ?? 'left'} visible={closestEdge !== null} />
        {children}
      </section>
    </KanbanColumnProvider>
  );
});
