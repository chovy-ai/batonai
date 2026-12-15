import type { ConversationSummary, FolderProject } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  ConversationDraftItem,
  ConversationProjectGroup,
  ConversationSearchResult,
  IConversationListModel,
  SidebarConversationSortOrder,
  SidebarProjectSortOrder,
  SidebarUndoArchiveNotice,
  VisibleSidebarTarget,
} from '../contract/conversation-list.interface';
import {
  ARCHIVED_INITIAL_LIMIT,
  buildProjectGroups,
  buildSearchResults,
  filterConversations,
  sortConversations,
  sortVisibleProjects,
} from './conversation-list-helpers';

export class ConversationListModel implements IConversationListModel {
  loading = false;
  error?: string = undefined;
  projects: FolderProject[] = [];
  conversations: ConversationSummary[] = [];
  drafts: ConversationDraftItem[] = [];
  selectedProjectIds: string[] = [];
  pinnedProjectIds: string[] = [];
  hiddenProjectIds: string[] = [];
  searchQuery = '';
  activeConversationId?: string = undefined;
  activeDraftId?: string = undefined;
  expandedSections: Record<string, boolean> = {
    pinned: true,
    working: true,
    archived: false,
  };
  projectLimits: Record<string, number> = {};
  archivedVisibleLimit = ARCHIVED_INITIAL_LIMIT;
  recentNextCursor?: string = undefined;
  archivedNextCursor?: string = undefined;
  serverSearchResults: ConversationSummary[] = [];
  undoNotice?: SidebarUndoArchiveNotice = undefined;
  projectSortOrder: SidebarProjectSortOrder = 'updated_at';
  conversationSortOrder: SidebarConversationSortOrder = 'updated_at';

  constructor() {
    makeAutoObservable(this, {
      projects: observable.ref,
      conversations: observable.ref,
      drafts: observable.ref,
      selectedProjectIds: observable.ref,
      pinnedProjectIds: observable.ref,
      hiddenProjectIds: observable.ref,
      expandedSections: observable.shallow,
      projectLimits: observable.shallow,
      serverSearchResults: observable.ref,
      undoNotice: observable.ref,
    });
  }

  get visibleProjects(): readonly FolderProject[] {
    return sortVisibleProjects(this.projects, this.pinnedProjectIds, this.hiddenProjectIds);
  }

  get filteredConversations(): readonly ConversationSummary[] {
    return filterConversations(
      this.conversations,
      this.searchQuery,
      this.selectedProjectIds,
      this.conversationSortOrder,
    );
  }

  get searchResults(): readonly ConversationSearchResult[] {
    if (this.serverSearchResults.length === 0) {
      return buildSearchResults(
        this.conversations,
        this.projects,
        this.searchQuery,
        this.selectedProjectIds,
      );
    }
    const merged = new Map<string, ConversationSummary>();
    for (const item of this.conversations) {
      merged.set(item.conversationId, item);
    }
    for (const item of this.serverSearchResults) {
      merged.set(item.conversationId, item);
    }
    return buildSearchResults(
      [...merged.values()],
      this.projects,
      this.searchQuery,
      this.selectedProjectIds,
    );
  }

  get pinnedConversations(): readonly ConversationSummary[] {
    return sortConversations(
      this.filteredConversations.filter((item) => item.pinned && !item.archived),
      this.conversationSortOrder,
    );
  }

  get recentConversations(): readonly ConversationSummary[] {
    return sortConversations(
      this.filteredConversations.filter((item) => !item.pinned && !item.archived),
      this.conversationSortOrder,
    );
  }

  get hasMoreRecent(): boolean {
    return Boolean(this.recentNextCursor);
  }

  get archivedConversations(): readonly ConversationSummary[] {
    return sortConversations(
      this.filteredConversations.filter((item) => item.archived),
      this.conversationSortOrder,
    );
  }

  get visibleArchivedConversations(): readonly ConversationSummary[] {
    return this.archivedConversations.slice(0, this.archivedVisibleLimit);
  }

  get archivedHiddenCount(): number {
    return Math.max(0, this.archivedConversations.length - this.archivedVisibleLimit);
  }

  get hasMoreArchived(): boolean {
    return this.archivedHiddenCount > 0 || Boolean(this.archivedNextCursor);
  }

  get projectGroups(): readonly ConversationProjectGroup[] {
    const selectedSet =
      this.selectedProjectIds.length > 0 ? new Set(this.selectedProjectIds) : null;
    const scopeProjects = selectedSet
      ? this.visibleProjects.filter((project) => selectedSet.has(project.id))
      : this.visibleProjects;
    return buildProjectGroups(
      scopeProjects,
      this.filteredConversations,
      this.projectLimits,
      this.pinnedProjectIds,
      this.projectSortOrder,
      this.conversationSortOrder,
    );
  }

  get visibleNavigationItems(): readonly VisibleSidebarTarget[] {
    if (this.searchQuery.trim().length > 0) {
      return this.searchResults.map((result) => ({
        kind: 'conversation',
        id: result.conversation.conversationId,
      }));
    }
    const items: VisibleSidebarTarget[] = [];
    for (const draft of this.drafts) {
      items.push({ kind: 'draft', id: draft.draftId });
    }
    if (this.expandedSections.pinned ?? true) {
      for (const conversation of this.pinnedConversations) {
        items.push({ kind: 'conversation', id: conversation.conversationId });
      }
    }
    if (this.projectGroups.length > 0) {
      for (const group of this.projectGroups) {
        if (this.expandedSections[`project:${group.project.id}`] ?? true) {
          for (const conversation of group.conversations) {
            items.push({ kind: 'conversation', id: conversation.conversationId });
          }
        }
      }
    } else if (this.expandedSections.working ?? true) {
      for (const conversation of this.recentConversations) {
        items.push({ kind: 'conversation', id: conversation.conversationId });
      }
    }
    if (this.expandedSections.archived ?? false) {
      for (const conversation of this.visibleArchivedConversations) {
        items.push({ kind: 'conversation', id: conversation.conversationId });
      }
    }
    return items;
  }
}
