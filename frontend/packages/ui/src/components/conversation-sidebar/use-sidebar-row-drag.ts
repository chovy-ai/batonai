import { draggable } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { type RefObject, useEffect, useState } from 'react';
import { SIDEBAR_CONVERSATION_DRAG_TYPE } from './conversation-sidebar-row-types';

export function useSidebarRowDrag(
  rowRef: RefObject<HTMLDivElement | null>,
  options: {
    readonly id: string;
    readonly pinned: boolean;
    readonly archived: boolean;
    readonly enabled: boolean;
  },
): boolean {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const element = rowRef.current;
    if (!element || !options.enabled) {
      return;
    }
    return draggable({
      element,
      getInitialData: () => ({
        type: SIDEBAR_CONVERSATION_DRAG_TYPE,
        conversationId: options.id,
        pinned: options.pinned,
        archived: options.archived,
      }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    });
  }, [options.archived, options.enabled, options.id, options.pinned, rowRef]);

  return dragging;
}
