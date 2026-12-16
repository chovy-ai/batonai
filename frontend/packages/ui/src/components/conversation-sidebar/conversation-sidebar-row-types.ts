import type { ChangeEvent, FocusEvent, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import type { SidebarProviderKind } from './conversation-hover-card';

export type ConversationRowStatus = 'running' | 'waiting' | 'input' | 'error' | 'unread' | 'ready';

export type ConversationSidebarRowVariant = 'card' | 'slim' | 'folder';

export interface ConversationSidebarCardProps {
  readonly displayTitle: string;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly environmentLabel?: string;
  readonly cwd?: string;
  readonly provider?: SidebarProviderKind;
  readonly backgroundTasks?: number;
  readonly status: ConversationRowStatus;
  readonly active: boolean;
  readonly pinned: boolean;
  readonly hasUnsentDraft: boolean;
  readonly editing: boolean;
  readonly editingValue: string;
  readonly renameAriaLabel: string;
  readonly unpinLabel: string;
  readonly trailing: ReactNode;
  readonly onSelect: () => void;
  readonly onDoubleClick: () => void;
  readonly onContextMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  readonly onQuickUnpin?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onRenameInput: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onRenameFocus: (event: FocusEvent<HTMLInputElement>) => void;
  readonly onRenameKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onRenameBlur: () => void;
}

export interface ConversationSidebarRowTrailingProps {
  readonly status: ConversationRowStatus;
  readonly statusLabel?: string;
  readonly variant?: ConversationSidebarRowVariant;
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
  readonly contextOnly?: boolean;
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
  readonly environmentLabel?: string;
  readonly cwd?: string;
  readonly provider?: SidebarProviderKind;
  readonly backgroundTasks?: number;
  readonly status: ConversationRowStatus;
  readonly variant?: ConversationSidebarRowVariant;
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
  const archived = props.archived ?? false;
  const inFolder = props.inFolder ?? false;
  const variant: ConversationSidebarRowVariant =
    props.variant ?? (inFolder ? 'folder' : archived ? 'slim' : 'card');
  return {
    pinned: props.pinned ?? false,
    archived,
    isDraft: props.isDraft ?? false,
    hasUnsentDraft: props.hasUnsentDraft ?? false,
    inFolder,
    variant,
    editing: props.editing ?? false,
    editingValue: props.editingValue ?? '',
    showJumpHints: props.showJumpHints ?? false,
    draggableEnabled: props.draggableEnabled ?? false,
  };
}

export function resolveSidebarRowSurfaceClass(opts: {
  readonly variant: ConversationSidebarRowVariant;
  readonly inFolder: boolean;
  readonly active: boolean;
  readonly hasUnsentDraft: boolean;
  readonly shouldRecede: boolean;
  readonly dragging: boolean;
}): string {
  const layoutClass =
    opts.variant === 'card'
      ? 'select-none'
      : opts.variant === 'slim'
        ? 'flex h-9 items-center gap-2.5 px-(--baton-sidebar-row-content-inset)'
        : cn(
            'flex min-h-8 items-center gap-2 px-(--baton-sidebar-row-content-inset) py-1.5',
            opts.inFolder ? 'ps-9' : 'group-data-[folder-rows=true]/folder-list:ps-9',
          );
  const toneClass = opts.active
    ? 'bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70 forced-colors:outline-2 forced-colors:outline-solid forced-colors:-outline-offset-2'
    : opts.hasUnsentDraft
      ? 'bg-warning/4 text-sidebar-foreground hover:bg-warning/8'
      : opts.shouldRecede
        ? 'text-sidebar-muted-foreground/75 hover:bg-sidebar-row-hover hover:text-sidebar-foreground'
        : 'bg-transparent text-sidebar-foreground hover:bg-sidebar-row-hover';
  return cn(
    'group/sidebar-row relative w-full overflow-hidden rounded-md text-left transition-colors',
    layoutClass,
    toneClass,
    opts.dragging && 'opacity-45',
  );
}

export function resolveSidebarIdleMetaClass(showQuickArchive: boolean, menuOpen: boolean): string {
  return cn(
    'inline-flex items-center justify-end transition-opacity',
    (showQuickArchive || menuOpen) &&
      'group-hover/sidebar-row:pointer-events-none group-hover/sidebar-row:absolute group-hover/sidebar-row:right-0 group-hover/sidebar-row:opacity-0 group-has-[:focus-visible]/sidebar-status-slot:pointer-events-none group-has-[:focus-visible]/sidebar-status-slot:absolute group-has-[:focus-visible]/sidebar-status-slot:right-0 group-has-[:focus-visible]/sidebar-status-slot:opacity-0',
    menuOpen && 'pointer-events-none absolute right-0 opacity-0',
  );
}

export function resolveSidebarMenuWrapperClass(contextOnly: boolean, open?: boolean): string {
  if (contextOnly) {
    return 'pointer-events-none absolute top-1 right-1 size-0 overflow-hidden opacity-0';
  }
  return cn(
    'flex shrink-0 items-center transition-opacity',
    open
      ? 'w-auto overflow-visible opacity-100'
      : 'w-0 overflow-hidden opacity-0 group-hover/sidebar-row:w-auto group-hover/sidebar-row:overflow-visible group-hover/sidebar-row:opacity-100 focus-within:w-auto focus-within:overflow-visible focus-within:opacity-100',
  );
}
