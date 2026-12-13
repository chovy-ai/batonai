import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { ConversationSummary, FolderProject } from '@batonai/data-service';

export type ConversationItemStatus = 'running' | 'waiting' | 'unread' | 'ready';

export type ProjectFolderStatusDot = 'waiting' | 'unread' | 'running';

export interface ConversationDraftItem {
  readonly draftId: string;
  readonly projectId?: string;
  readonly title: string;
  readonly cwd: string;
  readonly createdAt: string;
  readonly previewText?: string;
  readonly attachmentCount?: number;
}

export interface ConversationProjectGroup {
  readonly project: FolderProject;
  readonly conversations: readonly ConversationSummary[];
  readonly totalCount: number;
  readonly hiddenCount: number;
  readonly canShowLess: boolean;
  readonly statusDot?: ProjectFolderStatusDot;
  readonly pinned: boolean;
}

export interface ConversationSearchResult {
  readonly conversation: ConversationSummary;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly matchField: 'title' | 'preview' | 'cwd';
  readonly matchSnippet?: string;
}

export interface SidebarUndoArchiveNotice {
  readonly id: string;
  readonly conversationId: string;
  readonly title: string;
}

export interface VisibleSidebarTarget {
  readonly kind: 'draft' | 'conversation';
  readonly id: string;
}

export type SidebarProjectSortOrder = 'updated_at' | 'name';
export type SidebarConversationSortOrder = 'updated_at' | 'created_at';

export interface IConversationListModel {
  readonly loading: boolean;
  readonly error?: string;
  readonly projects: readonly FolderProject[];
  readonly visibleProjects: readonly FolderProject[];
  readonly conversations: readonly ConversationSummary[];
  readonly drafts: readonly ConversationDraftItem[];
  readonly selectedProjectIds: readonly string[];
  readonly pinnedProjectIds: readonly string[];
  readonly hiddenProjectIds: readonly string[];
  readonly searchQuery: string;
  readonly activeConversationId?: string;
  readonly activeDraftId?: string;
  readonly expandedSections: Readonly<Record<string, boolean>>;
  readonly archivedVisibleLimit: number;
  readonly undoNotice?: SidebarUndoArchiveNotice;
  readonly pinnedConversations: readonly ConversationSummary[];
  readonly recentConversations: readonly ConversationSummary[];
  readonly hasMoreRecent: boolean;
  readonly archivedConversations: readonly ConversationSummary[];
  readonly visibleArchivedConversations: readonly ConversationSummary[];
  readonly archivedHiddenCount: number;
  readonly hasMoreArchived: boolean;
  readonly projectGroups: readonly ConversationProjectGroup[];
  readonly filteredConversations: readonly ConversationSummary[];
  readonly searchResults: readonly ConversationSearchResult[];
  readonly visibleNavigationItems: readonly VisibleSidebarTarget[];
}

/** Manages sidebar projects, conversation summaries, drafts, filtering, and row commands. */
export interface IConversationListService extends BrandedService {
  readonly model: IConversationListModel;
  start(): void;
  refresh(): Promise<void>;
  selectProjectFilter(projectId?: string, multi?: boolean): void;
  clearProjectFilter(): void;
  togglePinProject(projectId: string): void;
  hideProject(projectId: string): void;
  setSearchQuery(query: string): void;
  setSortPreferences(sort: {
    projectSortOrder?: SidebarProjectSortOrder;
    conversationSortOrder?: SidebarConversationSortOrder;
  }): void;
  setActiveSelection(selection: { conversationId?: string; draftId?: string }): void;
  toggleSection(sectionId: string): void;
  showMoreInProject(projectId: string): void;
  showLessInProject(projectId: string): void;
  showMoreRecent(): Promise<void>;
  showMoreArchived(): Promise<void>;
  addProject(): Promise<FolderProject | undefined>;
  addProjectByPath(path: string): Promise<FolderProject | undefined>;
  resolveDroppedFilePath(file: File): string | undefined;
  openProjectInEditor(path: string): Promise<void>;
  createDraft(projectId?: string): ConversationDraftItem;
  refreshDraftPreviews(): void;
  removeDraft(draftId: string): void;
  rename(conversationId: string, title: string): Promise<void>;
  archive(conversationId: string): Promise<void>;
  restore(conversationId: string): Promise<void>;
  undoLastArchive(): Promise<void>;
  dismissUndoNotice(): void;
  pin(conversationId: string, pinned: boolean): Promise<void>;
  fork(conversationId: string): Promise<ConversationSummary>;
  remove(conversationId: string): Promise<void>;
  markCompletionRead(conversationId: string): Promise<void>;
  statusOf(summary: ConversationSummary): ConversationItemStatus;
}

export const IConversationListService =
  createServiceId<IConversationListService>()('conversationListService');
