import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import {
  draggable,
  dropTargetForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import {
  type ComponentProps,
  type KeyboardEvent,
  memo,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import {
  useKanbanBoardContext,
  useKanbanColumnContext,
  useKanbanSwimlaneContext,
} from './kanban-context';
import { createCardDropData, extractVerticalEdge, isCardDragData } from './kanban-dnd';
import { KanbanDropIndicator } from './kanban-drop-indicator';
import type { KanbanMoveDirection, KanbanVerticalEdge } from './kanban-types';

export interface KanbanCardProps extends Omit<ComponentProps<'article'>, 'children'> {
  itemId: string;
  columnId?: string;
  swimlaneId?: string;
  draggable?: boolean;
  selected?: boolean;
  active?: boolean;
  onKeyboardMove?: (direction: KanbanMoveDirection) => void;
  children: ReactNode;
}

const arrowDirectionMap: Partial<Record<string, KanbanMoveDirection>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

export const KanbanCard = memo(function KanbanCard({
  itemId,
  columnId: columnIdProp,
  swimlaneId: swimlaneIdProp,
  draggable: isDraggableProp = true,
  selected = false,
  active = false,
  onKeyboardMove,
  onKeyDown,
  className,
  children,
  ...props
}: KanbanCardProps) {
  const board = useKanbanBoardContext();
  const column = useKanbanColumnContext();
  const swimlane = useKanbanSwimlaneContext();
  const cardRef = useRef<HTMLElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [closestEdge, setClosestEdge] = useState<KanbanVerticalEdge | null>(null);

  const columnId = columnIdProp ?? column?.columnId;
  const swimlaneId = swimlaneIdProp ?? column?.swimlaneId ?? swimlane?.swimlaneId;
  const canDrag = isDraggableProp && !board?.dragDisabled;
  const sortingDisabled = board?.cardSortingDisabled ?? false;
  const dropDisabled = column?.dropDisabled ?? false;
  const isJustDropped = board?.lastDroppedItemId === itemId;

  useEffect(() => {
    const element = cardRef.current;
    const boardId = board?.boardId;
    if (!element || !boardId || !columnId) {
      return;
    }

    const baseData = {
      kind: 'kanban-card' as const,
      boardId,
      itemId,
      columnId,
      swimlaneId,
    };

    return combine(
      canDrag
        ? draggable({
            element,
            getInitialData: () => baseData,
            onDragStart: () => setIsDragging(true),
            onDrop: () => setIsDragging(false),
          })
        : () => undefined,
      dropTargetForElements({
        element,
        canDrop: ({ source }) =>
          !dropDisabled && !sortingDisabled && isCardDragData(source.data, boardId),
        getData: ({ input }) => createCardDropData(baseData, element, input),
        onDragEnter: ({ self, source }) =>
          setClosestEdge(source.data.itemId === itemId ? null : extractVerticalEdge(self.data)),
        onDrag: ({ self, source }) =>
          setClosestEdge(source.data.itemId === itemId ? null : extractVerticalEdge(self.data)),
        onDragLeave: () => setClosestEdge(null),
        onDrop: () => setClosestEdge(null),
      }),
    );
  }, [board?.boardId, canDrag, columnId, dropDisabled, itemId, sortingDisabled, swimlaneId]);

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event);
    if (
      event.defaultPrevented ||
      !canDrag ||
      !event.altKey ||
      !onKeyboardMove ||
      event.target !== event.currentTarget
    ) {
      return;
    }
    const direction = arrowDirectionMap[event.key];
    if (direction) {
      event.preventDefault();
      onKeyboardMove(direction);
    }
  });

  return (
    <article
      {...props}
      ref={cardRef}
      tabIndex={props.tabIndex ?? 0}
      data-slot="kanban-card"
      data-item-id={itemId}
      aria-keyshortcuts={
        canDrag && onKeyboardMove
          ? 'Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight'
          : undefined
      }
      data-selected={selected ? 'true' : undefined}
      data-active={active ? 'true' : undefined}
      data-dragging={isDragging ? 'true' : undefined}
      data-just-dropped={isJustDropped ? 'true' : undefined}
      onKeyDown={handleKeyDown}
      className={cn(
        'group/kanban-card relative flex flex-col rounded-lg border border-kanban-card bg-kanban-card px-2.5 font-kanban antialiased py-3 text-body text-kanban-foreground shadow-card outline-none motion-safe:transition-colors focus-visible:ring-2 focus-visible:ring-ring',
        canDrag && 'cursor-grab active:cursor-grabbing',
        !selected && 'hover:border-foreground/15 hover:bg-muted/40',
        selected && 'border-foreground/25 bg-selection hover:bg-selection-hover',
        active && 'ring-2 ring-ring/50',
        isJustDropped && 'ring-2 ring-ring',
        isDragging && 'opacity-50 shadow-floating ring-1 ring-ring',
        className,
      )}
    >
      <KanbanDropIndicator edge={closestEdge ?? 'top'} visible={closestEdge !== null} />
      {children}
    </article>
  );
});
