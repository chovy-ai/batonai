import type { ReactNode } from 'react';

export type WorkspaceRightPanelTab = 'subtasks' | 'diff' | 'files' | 'preview' | 'terminal';

export type RightPanelSurfaceKind = 'subtasks' | 'diff' | 'files' | 'file' | 'preview' | 'thread';

export type RightPanelSurfaceStatus = 'idle' | 'running' | 'waiting' | 'dirty';

export type RightPanelCreateKind =
  | 'subtasks'
  | 'side-chat'
  | 'files'
  | 'diff'
  | 'preview'
  | 'terminal';

export type RightPanelContextAction =
  | 'open-in-main'
  | 'copy-path'
  | 'duplicate'
  | 'close'
  | 'close-selected'
  | 'close-others'
  | 'close-right'
  | 'close-all';

export interface RightPanelSurfaceTab {
  readonly id: string;
  readonly kind: RightPanelSurfaceKind;
  readonly title: string;
  readonly tooltip?: string;
  readonly status?: RightPanelSurfaceStatus;
  readonly path?: string;
  readonly threadKind?: 'subtask' | 'side-chat';
  readonly targetId?: string;
}

export interface RightPanelCreateAction {
  readonly kind: RightPanelCreateKind;
  readonly label: string;
  readonly description?: string;
  readonly shortcut: string;
  readonly available: boolean;
  readonly disabledReason?: string;
}

export interface WorkspaceRightPanelLabels {
  readonly subtasks: string;
  readonly diff: string;
  readonly files: string;
  readonly preview: string;
  readonly terminal: string;
  readonly close: string;
  readonly maximize: string;
  readonly restore: string;
  readonly resize: string;
  readonly placeholderTitle: string;
  readonly placeholderDescription: string;
  readonly panelTitle?: string;
  readonly addSurface?: string;
  readonly emptyStateTitle?: string;
  readonly closeTab?: string;
  readonly scrollTabsLeft?: string;
  readonly scrollTabsRight?: string;
  readonly maximizeTooltip?: string;
  readonly restoreTooltip?: string;
  readonly closeTooltip?: string;
  readonly contextOpenInMain?: string;
  readonly contextCopyPath?: string;
  readonly contextDuplicate?: string;
  readonly contextClose?: string;
  readonly contextCloseSelected?: string;
  readonly contextCloseOthers?: string;
  readonly contextCloseRight?: string;
  readonly contextCloseAll?: string;
}

export interface WorkspaceRightPanelProps {
  readonly open: boolean;
  readonly width: number;
  readonly minWidth?: number;
  readonly maxWidth?: number;
  readonly maximized?: boolean;
  readonly showTrafficLightInset?: boolean;
  readonly labels: WorkspaceRightPanelLabels;
  readonly onClose: () => void;
  readonly onWidthChange: (width: number) => void;
  readonly onToggleMaximized: () => void;
  readonly surfaces?: readonly RightPanelSurfaceTab[];
  readonly activeSurfaceId?: string | null;
  readonly createActions?: readonly RightPanelCreateAction[];
  readonly addMenuRequestId?: number;
  readonly onActivateSurface?: (surfaceId: string) => void;
  readonly onCloseSurface?: (surfaceId: string) => void;
  readonly onCreateSurface?: (kind: RightPanelCreateKind) => void;
  readonly onContextAction?: (
    surfaceId: string,
    action: RightPanelContextAction,
    selectedIds: readonly string[],
  ) => void;
  readonly onMoveSurface?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void;
  readonly onSelectedIdsChange?: (ids: readonly string[]) => void;
  readonly children?: ReactNode;
  readonly activeTab?: WorkspaceRightPanelTab;
  readonly onSelectTab?: (tab: WorkspaceRightPanelTab) => void;
  readonly subtasksContent?: ReactNode;
}

export const RIGHT_PANEL_TAB_DRAG_TYPE = 'baton-right-panel-tab';

export function isTypingContext(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  if (target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]')) {
    return true;
  }
  return false;
}

export function hasBlockingOverlay(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return Boolean(
    document.querySelector(
      '[data-slot="dialog-popup"][data-open], [data-slot="alert-dialog-popup"][data-open], [data-slot="command-dialog-popup"][data-open], [data-slot="menu-popup"][data-open]',
    ),
  );
}
