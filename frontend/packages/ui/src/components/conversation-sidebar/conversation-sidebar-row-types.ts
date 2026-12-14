import type { MouseEvent } from 'react';
import type { SidebarProviderKind } from './conversation-hover-card';

export type ConversationRowStatus = 'running' | 'waiting' | 'input' | 'error' | 'unread' | 'ready';

export interface ConversationSidebarRowTrailingProps {
  readonly status: ConversationRowStatus;
  readonly statusLabel?: string;
  readonly pinned: boolean;
  readonly archived: boolean;
  readonly isDraft: boolean;
  readonly menuOpen: boolean;
  readonly timestamp?: string;
  readonly runningDuration?: string;
  readonly jumpIndex?: number;
  readonly showJumpHints: boolean;
  readonly unpinLabel: string;
  readonly archiveLabel: string;
  readonly restoreLabel: string;
  readonly onQuickUnpin?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onQuickArchive?: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const SIDEBAR_CONVERSATION_DRAG_TYPE = 'batonai/sidebar-conversation';

export const JUMP_HINT_SLOT_CLASS_NAME =
  'grid justify-items-end [&>*]:col-start-1 [&>*]:row-start-1 [&>:not([data-jump-hint])]:invisible';

export interface ConversationSidebarRowMenuLabels {
  readonly actions: string;
  readonly pin: string;
  readonly unpin: string;
  readonly rename: string;
  readonly archive: string;
  readonly restore: string;
  readonly remove: string;
  readonly filterProject?: string;
  readonly copyGroup?: string;
  readonly copyPath?: string;
  readonly openInEditor?: string;
  readonly copyId?: string;
  readonly fork?: string;
}

export interface ConversationSidebarRowMenuProps {
  readonly id: string;
  readonly pinned: boolean;
  readonly archived: boolean;
  readonly isDraft: boolean;
  readonly isRunning?: boolean;
  readonly open?: boolean;
  readonly anchorPosition?: { readonly x: number; readonly y: number } | null;
  readonly labels: ConversationSidebarRowMenuLabels;
  readonly onOpenChange?: (open: boolean) => void;
  readonly onStartRename?: (id: string) => void;
  readonly onTogglePin?: (id: string, pinned: boolean) => void;
  readonly onToggleArchive?: (id: string, archived: boolean) => void;
  readonly onFilterProject?: (id: string) => void;
  readonly onCopyPath?: (id: string) => void;
  readonly onOpenInEditor?: (id: string) => void;
  readonly onCopyId?: (id: string) => void;
  readonly onFork?: (id: string) => void;
  readonly onRemove?: (id: string) => void;
}

export interface ConversationSidebarRowLabels extends ConversationSidebarRowMenuLabels {
  readonly untitled: string;
  readonly backgroundTasksCount?: string;
  readonly statusRunning?: string;
  readonly statusWaiting?: string;
  readonly statusInput?: string;
  readonly statusError?: string;
  readonly statusUnread?: string;
  readonly hasDraft?: string;
}

export interface ConversationSidebarRowProps {
  readonly id: string;
  readonly title: string;
  readonly preview?: string;
  readonly timestamp?: string;
  readonly runningDuration?: string;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly cwd?: string;
  readonly provider?: SidebarProviderKind;
  readonly backgroundTasks?: number;
  readonly status: ConversationRowStatus;
  readonly active: boolean;
  readonly pinned?: boolean;
  readonly archived?: boolean;
  readonly isDraft?: boolean;
  readonly hasUnsentDraft?: boolean;
  readonly inFolder?: boolean;
  readonly editing?: boolean;
  readonly editingValue?: string;
  readonly jumpIndex?: number;
  readonly showJumpHints?: boolean;
  readonly draggableEnabled?: boolean;
  readonly defaultMenuOpen?: boolean;
  readonly labels: ConversationSidebarRowLabels;
  readonly onSelect: (id: string) => void;
  readonly onStartRename?: (id: string) => void;
  readonly onChangeRename?: (value: string) => void;
  readonly onCommitRename?: (id: string) => void;
  readonly onCancelRename?: () => void;
  readonly onTogglePin?: (id: string, pinned: boolean) => void;
  readonly onToggleArchive?: (id: string, archived: boolean) => void;
  readonly onFilterProject?: (id: string) => void;
  readonly onCopyPath?: (id: string) => void;
  readonly onOpenInEditor?: (id: string) => void;
  readonly onCopyId?: (id: string) => void;
  readonly onFork?: (id: string) => void;
  readonly onRemove?: (id: string) => void;
}

export function resolveRowStatusLabel(
  status: ConversationRowStatus,
  labels: ConversationSidebarRowLabels,
): string | undefined {
  switch (status) {
    case 'running':
      return labels.statusRunning;
    case 'waiting':
      return labels.statusWaiting;
    case 'input':
      return labels.statusInput;
    case 'error':
      return labels.statusError;
    case 'unread':
      return labels.statusUnread;
    default:
      return undefined;
  }
}

export function normalizeRowFlags(props: ConversationSidebarRowProps) {
  return {
    pinned: props.pinned ?? false,
    archived: props.archived ?? false,
    isDraft: props.isDraft ?? false,
    hasUnsentDraft: props.hasUnsentDraft ?? false,
    inFolder: props.inFolder ?? false,
    editing: props.editing ?? false,
    editingValue: props.editingValue ?? '',
    showJumpHints: props.showJumpHints ?? false,
    draggableEnabled: props.draggableEnabled ?? false,
  };
}
