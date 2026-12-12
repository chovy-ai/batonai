import {
  dropTargetForElements,
  monitorForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { SIDEBAR_CONVERSATION_DRAG_TYPE } from './conversation-sidebar-row-types';

export type SidebarDropZoneKind = 'pinned' | 'active' | 'archived';

export interface SidebarDropZoneProps {
  readonly zone: SidebarDropZoneKind;
  readonly boundaryLabel: string;
  readonly actionBadgeLabel: string;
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

export const SidebarDropZone = memo(function SidebarDropZone({
  zone,
  boundaryLabel,
  actionBadgeLabel,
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

  return (
    <div
      ref={ref}
      data-slot="sidebar-drop-zone"
      data-zone={zone}
      data-drop-active={isOver || undefined}
      className={cn(
        'relative flex flex-col gap-0.5 rounded-lg transition-colors',
        draggingAny && 'min-h-8',
        isOver && 'bg-primary/5 ring-1 ring-inset ring-primary/40',
        className,
      )}
    >
      {draggingAny ? (
        <div aria-hidden className="flex items-center gap-2 px-2 py-0.5 text-2xs font-medium">
          <span className={cn(isOver ? 'text-primary' : 'text-sidebar-muted-foreground')}>
            {boundaryLabel}
          </span>
          <span className={cn('h-px flex-1', isOver ? 'bg-primary/50' : 'bg-sidebar-border')} />
          {isOver ? (
            <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-2xs text-primary">
              {actionBadgeLabel}
            </span>
          ) : null}
        </div>
      ) : null}
      {children}
    </div>
  );
});
