import {
  draggable,
  dropTargetForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import {
  attachClosestEdge,
  type Edge,
  extractClosestEdge,
} from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge';
import { type RefObject, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { RIGHT_PANEL_TAB_DRAG_TYPE } from './right-panel-types';

export function useRightPanelTabDrag(
  tabRef: RefObject<HTMLDivElement | null>,
  surfaceId: string,
  enabled: boolean,
  onDropReorder?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void,
  onDragStart?: (surfaceId: string) => void,
) {
  const [dragging, setDragging] = useState(false);
  const [closestEdge, setClosestEdge] = useState<Edge | null>(null);

  const handleDropAction = usePersistCallback(
    (sourceId: string, targetId: string, edge: 'left' | 'right') => {
      onDropReorder?.(sourceId, targetId, edge);
    },
  );
  const handleDragStartAction = usePersistCallback((id: string) => {
    onDragStart?.(id);
  });

  useEffect(() => {
    const element = tabRef.current;
    if (!element || !enabled) {
      return;
    }
    const cleanDrag = draggable({
      element,
      getInitialData: () => ({ type: RIGHT_PANEL_TAB_DRAG_TYPE, surfaceId }),
      onDragStart: () => {
        setDragging(true);
        handleDragStartAction(surfaceId);
      },
      onDrop: () => setDragging(false),
    });
    const cleanDrop = dropTargetForElements({
      element,
      canDrop: ({ source }) =>
        source.data.type === RIGHT_PANEL_TAB_DRAG_TYPE && source.data.surfaceId !== surfaceId,
      getData: ({ input }) =>
        attachClosestEdge(
          { type: RIGHT_PANEL_TAB_DRAG_TYPE, surfaceId },
          { element, input, allowedEdges: ['left', 'right'] },
        ),
      onDragEnter: ({ self }) => setClosestEdge(extractClosestEdge(self.data)),
      onDrag: ({ self }) => setClosestEdge(extractClosestEdge(self.data)),
      onDragLeave: () => setClosestEdge(null),
      onDrop: ({ source, self }) => {
        const edge = extractClosestEdge(self.data);
        setClosestEdge(null);
        const sourceId = source.data.surfaceId;
        if (typeof sourceId === 'string' && (edge === 'left' || edge === 'right')) {
          handleDropAction(sourceId, surfaceId, edge);
        }
      },
    });
    return () => {
      cleanDrag();
      cleanDrop();
    };
  }, [enabled, surfaceId, tabRef]);

  return { dragging, closestEdge };
}
