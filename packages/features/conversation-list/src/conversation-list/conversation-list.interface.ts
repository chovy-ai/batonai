import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { ConversationSummary, FolderProject } from '@batonai/data-service';

export type ConversationItemStatus = 'running' | 'waiting' | 'unread' | 'ready';

export interface ConversationDraftItem {
  readonly draftId: string;
  readonly projectId?: string;
  readonly title: string;
  readonly cwd: string;
  readonly createdAt: string;
}

export interface ConversationProjectGroup {
  readonly project: FolderProject;
  readonly conversations: readonly ConversationSummary[];
  readonly totalCount: number;
  readonly hiddenCount: number;
}

export interface IConversationListModel {
  readonly loading: boolean;
  readonly error?: string;
  readonly projects: readonly FolderProject[];
  readonly conversations: readonly ConversationSummary[];
  readonly drafts: readonly ConversationDraftItem[];
  readonly selectedProjectId?: string;
  readonly searchQuery: string;
  readonly activeConversationId?: string;
  readonly activeDraftId?: string;
  readonly expandedSections: Readonly<Record<string, boolean>>;
  readonly pinnedConversations: readonly ConversationSummary[];
  readonly runningConversations: readonly ConversationSummary[];
  readonly archivedConversations: readonly ConversationSummary[];
  readonly projectGroups: readonly ConversationProjectGroup[];
  readonly filteredConversations: readonly ConversationSummary[];
}

/** Manages sidebar projects, conversation summaries, drafts, filtering, and row commands. */
export interface IConversationListService extends BrandedService {
  readonly model: IConversationListModel;
  start(): void;
  refresh(): Promise<void>;
  selectProjectFilter(projectId?: string): void;
  setSearchQuery(query: string): void;
  setActiveSelection(selection: { conversationId?: string; draftId?: string }): void;
  toggleSection(sectionId: string): void;
  showMoreInProject(projectId: string): void;
  addProject(): Promise<FolderProject | undefined>;
  createDraft(projectId?: string): ConversationDraftItem;
  removeDraft(draftId: string): void;
  rename(conversationId: string, title: string): Promise<void>;
  archive(conversationId: string): Promise<void>;
  restore(conversationId: string): Promise<void>;
  pin(conversationId: string, pinned: boolean): Promise<void>;
  remove(conversationId: string): Promise<void>;
  markCompletionRead(conversationId: string): Promise<void>;
  statusOf(summary: ConversationSummary): ConversationItemStatus;
}

export const IConversationListService =
  createServiceId<IConversationListService>()('conversationListService');
