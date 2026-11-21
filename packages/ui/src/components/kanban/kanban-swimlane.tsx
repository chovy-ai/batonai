import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import {
  draggable,
  dropTargetForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { attachClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge';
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
import { KanbanSwimlaneProvider, useKanbanBoardContext } from './kanban-context';
import { extractVerticalEdge, isSwimlaneDragData } from './kanban-dnd';
import { KanbanDropIndicator } from './kanban-drop-indicator';
import type { KanbanVerticalEdge } from './kanban-types';

export interface KanbanSwimlaneProps extends Omit<ComponentProps<'section'>, 'children'> {
  swimlaneId: string;
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  isLast?: boolean;
  draggable?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  children: ReactNode;
}

export const KanbanSwimlane = memo(function KanbanSwimlane({
  swimlaneId,
  collapsed: controlledCollapsed,
  defaultCollapsed = false,
  isLast = false,
  draggable: allowDrag = true,
  onCollapsedChange,
  className,
  children,
  ...props
}: KanbanSwimlaneProps) {
  const board = useKanbanBoardContext();
  const laneRef = useRef<HTMLElement | null>(null);
  const dragHandleRef = useRef<HTMLSpanElement | null>(null);
  const [edge, setEdge] = useState<KanbanVerticalEdge | null>(null);
  const [dragging, setDragging] = useState(false);
  const canDragLane = allowDrag && board?.swimlaneDragDisabled === false;
  const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);
  const collapsed = controlledCollapsed ?? internalCollapsed;

  const setCollapsed = usePersistCallback((next: boolean) => {
    if (controlledCollapsed === undefined) {
      setInternalCollapsed(next);
    }
    onCollapsedChange?.(next);
  });

  useEffect(() => {
    const element = laneRef.current;
    const handle = dragHandleRef.current;
    const boardId = board?.boardId;
    if (!canDragLane || !element || !handle || !boardId) {
      return;
    }

    const data = { kind: 'kanban-swimlane', swimlaneId, boardId };
    return combine(
      draggable({
        element,
        dragHandle: handle,
        getInitialData: () => data,
        onDragStart: () => setDragging(true),
        onDrop: () => setDragging(false),
      }),
      dropTargetForElements({
        element,
        canDrop: ({ source }) =>
          isSwimlaneDragData(source.data, boardId) && source.data.swimlaneId !== swimlaneId,
        getData: ({ input }) =>
          attachClosestEdge(data, { element, input, allowedEdges: ['top', 'bottom'] }),
        onDragEnter: ({ self }) => setEdge(extractVerticalEdge(self.data)),
        onDrag: ({ self }) => setEdge(extractVerticalEdge(self.data)),
        onDragLeave: () => setEdge(null),
        onDrop: () => setEdge(null),
      }),
    );
  }, [board?.boardId, canDragLane, swimlaneId]);

  const contextValue = useMemo(
    () => ({
      swimlaneId,
      collapsed,
      isLast,
      dragHandleRef: canDragLane ? dragHandleRef : undefined,
      onCollapsedChange: setCollapsed,
    }),
    [canDragLane, collapsed, isLast, swimlaneId],
  );

  return (
    <KanbanSwimlaneProvider value={contextValue}>
      <section
        {...props}
        ref={laneRef}
        data-slot="kanban-swimlane"
        data-swimlane-id={swimlaneId}
        data-collapsed={collapsed ? 'true' : undefined}
        data-last={isLast ? 'true' : undefined}
        className={cn(
          'relative flex w-max min-w-full flex-col',
          dragging && 'opacity-50',
          className,
        )}
      >
        <KanbanDropIndicator edge={edge ?? 'top'} visible={edge !== null} />
        {children}
      </section>
    </KanbanSwimlaneProvider>
  );
});
