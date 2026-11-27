import { createContext, type RefObject, useContext } from 'react';
import type { KanbanColumnWidth, KanbanDensity, KanbanLayout } from './kanban-types';

export interface KanbanBoardContextValue {
  boardId: string;
  layout: KanbanLayout;
  density: KanbanDensity;
  columnWidth: KanbanColumnWidth;
  fitColumnCount?: number;
  dragDisabled: boolean;
  cardSortingDisabled: boolean;
  columnDragDisabled: boolean;
  swimlaneDragDisabled: boolean;
  lastDroppedItemId: string | null;
  hoveredCollapsedColumnId: string | null;
  setHoveredCollapsedColumnId: (columnId: string | null) => void;
}

export interface KanbanColumnContextValue {
  columnId: string;
  swimlaneId?: string;
  title?: string;
  count?: number;
  collapsed: boolean;
  dropDisabled: boolean;
  dropDisabledMessage?: string;
  draggable: boolean;
  dragHandleRef: RefObject<HTMLElement | null>;
  onCollapsedChange?: (collapsed: boolean) => void;
}

export interface KanbanSwimlaneContextValue {
  swimlaneId: string;
  collapsed: boolean;
  isLast: boolean;
  dragHandleRef?: RefObject<HTMLSpanElement | null>;
  onCollapsedChange?: (collapsed: boolean) => void;
}

const KanbanBoardContext = createContext<KanbanBoardContextValue | null>(null);
const KanbanColumnContext = createContext<KanbanColumnContextValue | null>(null);
const KanbanSwimlaneContext = createContext<KanbanSwimlaneContextValue | null>(null);

export const KanbanBoardProvider = KanbanBoardContext.Provider;
export const KanbanColumnProvider = KanbanColumnContext.Provider;
export const KanbanSwimlaneProvider = KanbanSwimlaneContext.Provider;

export function useKanbanBoardContext(): KanbanBoardContextValue | null {
  return useContext(KanbanBoardContext);
}

export function useKanbanColumnContext(): KanbanColumnContextValue | null {
  return useContext(KanbanColumnContext);
}

export function useKanbanSwimlaneContext(): KanbanSwimlaneContextValue | null {
  return useContext(KanbanSwimlaneContext);
}
