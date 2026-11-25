import { type ComponentProps, memo, type ReactNode, useMemo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { TriangleAlert } from '../../icons';
import { cn } from '../../lib/cn';
import {
  KanbanColumnProvider,
  useKanbanBoardContext,
  useKanbanSwimlaneContext,
} from './kanban-context';
import { useKanbanCellDrop } from './use-kanban-cell-drop';

export interface KanbanSwimlaneCellProps extends Omit<ComponentProps<'div'>, 'children'> {
  columnId: string;
  swimlaneId?: string;
  title?: string;
  collapsed?: boolean;
  isLastSwimlane?: boolean;
  onExpandColumn?: () => void;
  dropDisabled?: boolean;
  dropDisabledMessage?: string;
  emptyMessage?: string;
  isEmpty?: boolean;
  footer?: ReactNode;
  children?: ReactNode;
}

function renderEmptyDropzone(active: boolean, message: string) {
  return (
    <div
      data-slot="kanban-empty-dropzone"
      className={cn(
        'flex items-center justify-center rounded-lg px-3 py-6 text-center text-caption text-muted-foreground transition-colors',
        active && 'border border-dashed border-ring bg-selection/60 text-foreground',
      )}
    >
      {message}
    </div>
  );
}

function renderDropDisabledOverlay(message: string) {
  return (
    <div
      role="status"
      data-slot="kanban-drop-disabled-overlay"
      className="pointer-events-none absolute inset-1 z-20 flex flex-col items-center justify-center gap-1.5 rounded-lg border border-danger bg-destructive-muted/90 px-3 py-3 text-center text-caption font-medium text-destructive"
    >
      <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

const collapsedCellClass =
  'flex min-h-20 w-12 shrink-0 rounded-lg bg-kanban-column inset-ring inset-ring-border/75 transition-colors hover:bg-selection';

function renderCollapsedCell(
  columnId: string,
  swimlaneId: string | undefined,
  isLast: boolean,
  isSyncedHover: boolean,
  handlers: { onClick: () => void; onMouseEnter: () => void; onMouseLeave: () => void },
  className?: string,
) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      data-slot="kanban-swimlane-cell"
      data-column-id={columnId}
      data-swimlane-id={swimlaneId}
      data-last={isLast ? 'true' : undefined}
      data-collapsed="true"
      {...handlers}
      className={cn(collapsedCellClass, isSyncedHover && 'bg-selection', className)}
    />
  );
}

export const KanbanSwimlaneCell = memo(function KanbanSwimlaneCell({
  columnId,
  swimlaneId: swimlaneIdProp,
  title,
  collapsed = false,
  isLastSwimlane: isLastSwimlaneProp,
  onExpandColumn,
  dropDisabled = false,
  dropDisabledMessage,
  emptyMessage,
  isEmpty = false,
  footer,
  className,
  children,
  ...props
}: KanbanSwimlaneCellProps) {
  const t = useTranslator(uiMessages);
  const resolvedDropDisabledMessage = dropDisabledMessage ?? t('kanbanDropAreaDisabled');
  const board = useKanbanBoardContext();
  const swimlane = useKanbanSwimlaneContext();
  const cellRef = useRef<HTMLDivElement | null>(null);
  const noopHandleRef = useRef<HTMLElement | null>(null);

  const swimlaneId = swimlaneIdProp ?? swimlane?.swimlaneId;
  const isSwimlaneCollapsed = swimlane?.collapsed ?? false;
  const isLast = isLastSwimlaneProp ?? swimlane?.isLast ?? false;

  const { isDraggingOver } = useKanbanCellDrop({
    elementRef: cellRef,
    boardId: board?.boardId,
    columnId: collapsed ? undefined : columnId,
    swimlaneId,
    dropDisabled,
    dropDisabledMessage: resolvedDropDisabledMessage,
    enableAutoScroll: false,
  });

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

  const handleExpandClick = usePersistCallback(() => {
    onExpandColumn?.();
  });

  const columnContext = useMemo(
    () => ({
      columnId,
      swimlaneId,
      title,
      collapsed,
      dropDisabled,
      dropDisabledMessage: resolvedDropDisabledMessage,
      draggable: false,
      dragHandleRef: noopHandleRef,
    }),
    [collapsed, columnId, dropDisabled, resolvedDropDisabledMessage, swimlaneId, title],
  );

  if (isSwimlaneCollapsed) {
    return null;
  }

  if (collapsed) {
    return renderCollapsedCell(
      columnId,
      swimlaneId,
      isLast,
      board?.hoveredCollapsedColumnId === columnId,
      {
        onClick: handleExpandClick,
        onMouseEnter: handleMouseEnter,
        onMouseLeave: handleMouseLeave,
      },
      className,
    );
  }

  const showDisabledOverlay = isDraggingOver && dropDisabled;
  const showEmptyDropzone = isEmpty && (isDraggingOver || Boolean(emptyMessage));
  const isActiveDropTarget = isDraggingOver && !dropDisabled;

  return (
    <KanbanColumnProvider value={columnContext}>
      <div
        {...props}
        ref={cellRef}
        data-slot="kanban-swimlane-cell"
        data-column-id={columnId}
        data-swimlane-id={swimlaneId}
        data-last={isLast ? 'true' : undefined}
        data-dragging-over={isDraggingOver ? 'true' : undefined}
        data-drop-disabled={dropDisabled ? 'true' : undefined}
        className={cn(
          'group/kanban-cell relative flex min-h-30 w-70 shrink-0 flex-col gap-2 rounded-lg bg-kanban-column px-3 pt-3 pb-2 inset-ring inset-ring-border/75 motion-safe:transition-colors',
          isActiveDropTarget && 'bg-selection/50',
          className,
        )}
      >
        {children}
        {showEmptyDropzone &&
          renderEmptyDropzone(isActiveDropTarget, emptyMessage ?? t('kanbanDropToColumn'))}
        {footer && <div className="mt-auto">{footer}</div>}
        {showDisabledOverlay && renderDropDisabledOverlay(resolvedDropDisabledMessage)}
      </div>
    </KanbanColumnProvider>
  );
});
