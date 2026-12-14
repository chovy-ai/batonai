import type { ReactNode } from 'react';
import type { ConversationDraftItemView } from './conversation-draft-block';
import type { ConversationProjectFilterLabels } from './conversation-project-filter';
import type { SidebarProjectOption } from './conversation-project-filter-item';

export type { ConversationDraftItemView } from './conversation-draft-block';
export type { SidebarProjectOption } from './conversation-project-filter-item';

export interface SidebarSearchResultItem {
  readonly id: string;
  readonly title: string;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly matchLabel?: string;
  readonly matchSnippet?: string;
  readonly timestamp?: string;
  readonly archived?: boolean;
  readonly active?: boolean;
}

export interface SidebarDeleteDialogConfig {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onConfirm: () => void;
}

export interface ConversationSidebarShellLabels extends ConversationProjectFilterLabels {
  readonly newConversation: string;
  readonly searchPlaceholder: string;
  readonly clearSearch: string;
  readonly recentSearches?: string;
  readonly clearSearchHistory?: string;
  readonly dropFolderLabel?: string;
  readonly draftEmptyLabel?: string;
  readonly draftDiscardLabel?: string;
  readonly searchEmptyLabel?: string;
  readonly searchUntitledLabel?: string;
  readonly searchArchivedLabel?: string;
}

export interface ConversationSidebarShellProps {
  readonly searchQuery: string;
  readonly recentSearchQueries?: readonly string[];
  readonly projects: readonly SidebarProjectOption[];
  readonly selectedProjectId?: string;
  readonly selectedProjectIds?: readonly string[];
  readonly defaultProjectFilterOpen?: boolean;
  readonly newConversationDisabled?: boolean;
  readonly newConversationShortcutLabel?: string;
  readonly newConversationHint?: string;
  readonly searchResults?: readonly SidebarSearchResultItem[];
  readonly drafts?: readonly ConversationDraftItemView[];
  readonly showJumpHints?: boolean;
  readonly forceFolderDropOverlay?: boolean;
  readonly deleteDialog?: SidebarDeleteDialogConfig;
  readonly labels: ConversationSidebarShellLabels;
  readonly onSearchChange: (query: string) => void;
  readonly onClearSearchHistory?: () => void;
  readonly onSelectSearchResult?: (conversationId: string) => void;
  readonly onSelectProjectFilter: (projectId?: string, multi?: boolean) => void;
  readonly onTogglePinProject?: (projectId: string) => void;
  readonly onAddProject: () => void;
  readonly onNewConversation: () => void;
  readonly onSelectDraft?: (draftId: string) => void;
  readonly onDiscardDraft?: (draftId: string) => void;
  readonly onDropFolderFiles?: (files: readonly File[]) => void;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}
