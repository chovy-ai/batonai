import type { ReactNode } from 'react';
import type { PopoverCreateHandle } from '../popover/popover-create-handle';
import type { DetailsPanelPresentation, PanelLayoutControlsLabels } from './panel-layout-controls';

export interface ParentConversationLink {
  readonly id: string;
  readonly title: string;
}

export interface HeaderMenuAnchorPoint {
  readonly x: number;
  readonly y: number;
}

export interface ConversationHeaderMenuLabels {
  readonly rename: string;
  readonly fork: string;
  readonly compact: string;
  readonly pin?: string;
  readonly unpin?: string;
  readonly copy?: string;
  readonly copyPath?: string;
  readonly copyConversationId?: string;
  readonly copied?: string;
  readonly archive?: string;
  readonly restore?: string;
  readonly delete?: string;
  readonly deleteConfirmTitle?: string;
  readonly deleteConfirmDescription?: string;
  readonly cancel?: string;
}

export interface ConversationHeaderLabels
  extends ConversationHeaderMenuLabels,
    PanelLayoutControlsLabels {
  readonly untitled: string;
  readonly actions: string;
  readonly titleActions?: string;
  readonly newInProject?: string;
  readonly openParentConversation?: string;
  readonly emptyTitleWarning?: string;
}

export interface ConversationHeaderProps {
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly parentConversation?: ParentConversationLink;
  readonly title: string;
  readonly showTitle?: boolean;
  readonly canMutate: boolean;
  readonly pinned?: boolean;
  readonly archived?: boolean;
  readonly isRunning?: boolean;
  readonly cwd?: string;
  readonly conversationId?: string;
  readonly pinShortcutLabel?: string;
  readonly detailsOpen: boolean;
  readonly detailsPresentation?: DetailsPanelPresentation;
  readonly detailsPopoverHandle?: ReturnType<typeof PopoverCreateHandle>;
  readonly showDetailsControl?: boolean;
  readonly showRightPanelControl?: boolean;
  readonly rightPanelOpen: boolean;
  readonly rightPanelMaximized?: boolean;
  readonly rightPanelAvailable?: boolean;
  readonly leadingSlot?: ReactNode;
  readonly navigatorSlot?: ReactNode;
  readonly labels: ConversationHeaderLabels;
  readonly onNewInProject?: () => void;
  readonly onNavigateConversation?: (conversationId: string) => void;
  readonly onRename: (title: string) => void;
  readonly onFork: () => void;
  readonly onCompact: () => void;
  readonly onTogglePin?: () => void;
  readonly onToggleArchive?: () => void;
  readonly onDelete?: () => void;
  readonly onToggleDetails: () => void;
  readonly onToggleRightPanel: () => void;
  readonly onToggleRightPanelMaximized?: () => void;
}
