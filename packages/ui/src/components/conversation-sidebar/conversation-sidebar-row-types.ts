import type { SidebarProviderKind } from './conversation-hover-card';
import type { ConversationSidebarRowMenuLabels } from './conversation-sidebar-row-menu';

export type ConversationRowStatus = 'running' | 'waiting' | 'unread' | 'ready';

export const SIDEBAR_CONVERSATION_DRAG_TYPE = 'batonai/sidebar-conversation';

export interface ConversationSidebarRowLabels extends ConversationSidebarRowMenuLabels {
  readonly untitled: string;
  readonly backgroundTasksCount?: string;
}

export interface ConversationSidebarRowProps {
  readonly id: string;
  readonly title: string;
  readonly preview?: string;
  readonly timestamp?: string;
  readonly runningDuration?: string;
  readonly projectTitle?: string;
  readonly cwd?: string;
  readonly provider?: SidebarProviderKind;
  readonly backgroundTasks?: number;
  readonly status: ConversationRowStatus;
  readonly active: boolean;
  readonly pinned?: boolean;
  readonly archived?: boolean;
  readonly isDraft?: boolean;
  readonly editing?: boolean;
  readonly editingValue?: string;
  readonly jumpIndex?: number;
  readonly showJumpHints?: boolean;
  readonly draggableEnabled?: boolean;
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

export function normalizeRowFlags(props: ConversationSidebarRowProps) {
  return {
    pinned: props.pinned ?? false,
    archived: props.archived ?? false,
    isDraft: props.isDraft ?? false,
    editing: props.editing ?? false,
    editingValue: props.editingValue ?? '',
    showJumpHints: props.showJumpHints ?? false,
    draggableEnabled: props.draggableEnabled ?? false,
  };
}
