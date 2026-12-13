import {
  dropTargetForElements,
  monitorForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { CircleCheck, Pin, Undo2 } from '../../icons';
import { cn } from '../../lib/cn';
import { SIDEBAR_CONVERSATION_DRAG_TYPE } from './conversation-sidebar-row-types';

export type SidebarDropZoneKind = 'pinned' | 'active' | 'archived';

export interface SidebarDropZoneProps {
  readonly zone: SidebarDropZoneKind;
  readonly boundaryLabel: string;
  readonly actionBadgeLabel: string;
  readonly isEmpty?: boolean;
  readonly forceDragging?: boolean;
  readonly forceOver?: boolean;
  readonly className?: string;
  readonly onDropConversation: (conversationId: string, zone: SidebarDropZoneKind) => void;
  readonly children: ReactNode;
}

function isConversationDragData(data: Record<string, unknown>): data is {
  type: string;
  conversationId: string;
  pinned?: boolean;
  archived?: boolean;
} {
  return (
    data.type === SIDEBAR_CONVERSATION_DRAG_TYPE &&
    typeof data.conversationId === 'string' &&
    data.conversationId.length > 0
  );
}

function renderZoneIcon(zone: SidebarDropZoneKind) {
  if (zone === 'pinned') {
    return <Pin className="size-3" aria-hidden />;
  }
  if (zone === 'archived') {
    return <CircleCheck className="size-3" aria-hidden />;
  }
  return <Undo2 className="size-3" aria-hidden />;
}

export const SidebarDropZone = memo(function SidebarDropZone({
  zone,
  boundaryLabel,
  actionBadgeLabel,
  isEmpty = false,
  forceDragging = false,
  forceOver = false,
  className,
  onDropConversation,
  children,
}: SidebarDropZoneProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [draggingAny, setDraggingAny] = useState(false);
  const [isOver, setIsOver] = useState(false);

  useEffect(() => {
    return monitorForElements({
      canMonitor: ({ source }) => isConversationDragData(source.data),
      onDragStart: () => setDraggingAny(true),
      onDrop: () => {
        setDraggingAny(false);
        setIsOver(false);
      },
    });
  }, []);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    return dropTargetForElements({
      element,
      canDrop: ({ source }) => isConversationDragData(source.data),
      onDragEnter: () => setIsOver(true),
      onDragLeave: () => setIsOver(false),
      onDrop: ({ source }) => {
        setIsOver(false);
        if (isConversationDragData(source.data)) {
          onDropConversation(source.data.conversationId, zone);
        }
      },
    });
  }, [onDropConversation, zone]);

  const showDragging = forceDragging || draggingAny;
  const showOver = forceOver || isOver;

  return (
    <div
      ref={ref}
      data-slot="sidebar-drop-zone"
      data-zone={zone}
      data-drop-active={showOver || undefined}
      className={cn(
        'relative flex flex-col gap-0.5 rounded-md transition-colors',
        showDragging && 'min-h-8',
        showOver && !isEmpty && 'bg-primary/5 ring-1 ring-inset ring-primary/40',
        className,
      )}
    >
      {showDragging ? (
        <div
          aria-hidden
          data-slot="sidebar-drag-boundary"
          className="flex h-6 items-center gap-2 px-2 text-xs font-medium"
        >
          <span
            className={cn('shrink-0', showOver ? 'text-primary' : 'text-sidebar-foreground/80')}
          >
            {boundaryLabel}
          </span>
          <span
            className={cn('h-px flex-1', showOver ? 'bg-primary/50' : 'bg-sidebar-foreground/25')}
          />
          {showOver ? (
            <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-sm border border-primary/40 bg-primary/10 px-1.5 text-2xs font-medium text-primary">
              {renderZoneIcon(zone)}
              <span>{actionBadgeLabel}</span>
            </span>
          ) : null}
        </div>
      ) : null}
      {children}
      {showDragging && isEmpty ? (
        <div
          aria-hidden
          data-slot="sidebar-drop-placeholder"
          className={cn(
            'mx-0.5 flex h-9 items-center justify-center rounded-md border border-dashed text-xs',
            showOver
              ? 'border-primary/40 bg-primary/5 text-primary'
              : 'border-sidebar-foreground/25 text-sidebar-foreground/80',
          )}
        >
          {boundaryLabel}
        </div>
      ) : null}
    </div>
  );
});
