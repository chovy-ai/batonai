import type { ConversationSummary, FolderProject } from '@batonai/data-service';
import { makeAutoObservable } from 'mobx';
import type {
  ConversationDraftItem,
  ConversationProjectGroup,
  ConversationSearchResult,
  IConversationListModel,
  SidebarUndoArchiveNotice,
  VisibleSidebarTarget,
} from '../conversation-list.interface';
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
  undoNotice?: SidebarUndoArchiveNotice = undefined;

  constructor() {
    makeAutoObservable(this);
  }

  get selectedProjectId(): string | undefined {
    return this.selectedProjectIds.length === 1 ? this.selectedProjectIds[0] : undefined;
  }

  get visibleProjects(): readonly FolderProject[] {
    return sortVisibleProjects(this.projects, this.pinnedProjectIds, this.hiddenProjectIds);
  }

  get filteredConversations(): readonly ConversationSummary[] {
    return filterConversations(this.conversations, this.searchQuery, this.selectedProjectIds);
  }

  get searchResults(): readonly ConversationSearchResult[] {
    return buildSearchResults(
      this.conversations,
      this.projects,
      this.searchQuery,
      this.selectedProjectIds,
    );
  }

  get pinnedConversations(): readonly ConversationSummary[] {
    return sortConversations(
      this.filteredConversations.filter((item) => item.pinned && !item.archived),
    );
  }

  get runningConversations(): readonly ConversationSummary[] {
    return sortConversations(
      this.filteredConversations.filter(
        (item) => !item.archived && (item.status === 'running' || item.pendingInteractionCount > 0),
      ),
    );
  }

  get archivedConversations(): readonly ConversationSummary[] {
    return sortConversations(this.filteredConversations.filter((item) => item.archived));
  }

  get visibleArchivedConversations(): readonly ConversationSummary[] {
    return this.archivedConversations.slice(0, this.archivedVisibleLimit);
  }

  get archivedHiddenCount(): number {
    return Math.max(0, this.archivedConversations.length - this.archivedVisibleLimit);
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
    for (const group of this.projectGroups) {
      if (this.expandedSections[`project:${group.project.id}`] ?? true) {
        for (const conversation of group.conversations) {
          items.push({ kind: 'conversation', id: conversation.conversationId });
        }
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
