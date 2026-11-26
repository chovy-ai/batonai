import { type ComponentProps, memo, type ReactNode, useRef } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { TriangleAlert } from '../../icons';
import { cn } from '../../lib/cn';
import { useKanbanBoardContext, useKanbanColumnContext } from './kanban-context';
import { useKanbanCellDrop } from './use-kanban-cell-drop';

export interface KanbanColumnContentProps extends Omit<ComponentProps<'div'>, 'children'> {
  emptyMessage?: string;
  isEmpty?: boolean;
  dropDisabled?: boolean;
  dropDisabledMessage?: string;
  children?: ReactNode;
}

export const KanbanColumnContent = memo(function KanbanColumnContent({
  emptyMessage,
  isEmpty = false,
  dropDisabled: dropDisabledProp,
  dropDisabledMessage: dropDisabledMessageProp,
  className,
  children,
  ...props
}: KanbanColumnContentProps) {
  const t = useTranslator(uiMessages);
  const board = useKanbanBoardContext();
  const column = useKanbanColumnContext();
  const contentRef = useRef<HTMLDivElement | null>(null);

  const collapsed = column?.collapsed ?? false;
  const dropDisabled = dropDisabledProp ?? column?.dropDisabled ?? false;
  const dropDisabledMessage =
    dropDisabledMessageProp ?? column?.dropDisabledMessage ?? t('kanbanDropColumnDisabled');

  const { isDraggingOver } = useKanbanCellDrop({
    elementRef: contentRef,
    boardId: board?.boardId,
    columnId: column?.columnId,
    swimlaneId: column?.swimlaneId,
    dropDisabled,
    dropDisabledMessage,
    enableAutoScroll: board?.layout !== 'swimlanes',
  });

  if (collapsed) {
    return null;
  }

  const showDisabledOverlay = isDraggingOver && dropDisabled;
  const showEmptyDropzone = isEmpty && (isDraggingOver || Boolean(emptyMessage));

  return (
    <div
      {...props}
      ref={contentRef}
      data-slot="kanban-column-content"
      data-dragging-over={isDraggingOver ? 'true' : undefined}
      data-drop-disabled={dropDisabled ? 'true' : undefined}
      className={cn(
        'baton-scrollbar relative flex min-h-20 flex-1 flex-col gap-2 overflow-y-auto -mx-0.5 px-0.5 pb-0.5 transition-colors',
        board?.density === 'compact' ? 'pt-0' : 'pt-1',
        isDraggingOver && !dropDisabled && 'rounded-lg bg-selection/50',
        className,
      )}
    >
      {children}
      {showEmptyDropzone && (
        <div
          data-slot="kanban-empty-dropzone"
          className={cn(
            'flex items-center justify-center rounded-lg px-3 py-8 text-center text-caption text-muted-foreground transition-colors',
            isDraggingOver &&
              !dropDisabled &&
              'border border-dashed border-ring bg-selection/60 text-foreground',
          )}
        >
          {emptyMessage ?? t('kanbanDropToColumn')}
        </div>
      )}
      {showDisabledOverlay && (
        <div
          role="status"
          data-slot="kanban-drop-disabled-overlay"
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 rounded-lg border border-danger bg-destructive-muted/90 px-3 py-4 text-center text-caption font-medium text-destructive"
        >
          <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
          <span>{dropDisabledMessage}</span>
        </div>
      )}
    </div>
  );
});
