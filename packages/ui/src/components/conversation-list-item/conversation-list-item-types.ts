import type { ReactNode } from 'react';

export interface ConversationListItemProps {
  readonly title: string;
  /** Enables inline title editing directly inside the card without a modal dialog. */
  readonly renaming?: boolean;
  readonly renameDisabled?: boolean;
  readonly onCommitRename?: (nextTitle: string) => void;
  readonly onCancelRename?: () => void;
  /** Latest available message or draft preview. */
  readonly summary?: string;
  readonly draft?: boolean;
  /** Project monogram or dashed placeholder rendered at top-left (Line 1). */
  readonly projectBadge?: ReactNode;
  /** Project or repository name rendered at top-left (Line 1). */
  readonly projectName?: string;
  /** Compact monospace relative timestamp rendered at top-right (Line 1). */
  readonly timestamp?: string;
  /** Live or completion status badge rendered at top-right in place of timestamp (e.g. Working / Done). */
  readonly statusBadge?: ReactNode;
  /** Shows a subtle pin icon beside the timestamp. */
  readonly pinned?: boolean;
  /** Shows a crisp unread indicator dot beside the title (Line 2). */
  readonly unread?: boolean;
  /** Engineering metadata rendered at bottom-left (Line 3, e.g. branch / workdir / PR). */
  readonly meta?: ReactNode;
  /** Provider/status mark rendered at bottom-right (Line 3). */
  readonly provider?: ReactNode;
  /** Optional legacy leading icon when using compact 2-line mode. */
  readonly leading?: ReactNode;
  /** Optional legacy trailing status when using compact 2-line mode. */
  readonly trailing?: ReactNode;
  /** Quick actions revealed in place of the top-right timestamp on hover/focus/menu-open. */
  readonly actions?: ReactNode;
  readonly actionsVisible?: boolean;
  readonly selected?: boolean;
  /** Stable identity within this sidebar, including when the row moves between sections. */
  readonly conversationKey?: string;
  readonly multiSelected?: boolean;
  readonly muted?: boolean;
  readonly onSelect: () => void;
  /** Invoked on Cmd/Ctrl+Click or middle-click to open the session in a new top tab. */
  readonly onOpenInNewTab?: () => void;
  /** Invoked on double-clicking the card title for inline rename. */
  readonly onDoubleClickTitle?: () => void;
}
