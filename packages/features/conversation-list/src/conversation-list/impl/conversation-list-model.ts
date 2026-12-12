import type { ConversationSummary, FolderProject } from '@batonai/data-service';
import { makeAutoObservable } from 'mobx';
import type {
  ConversationDraftItem,
  ConversationProjectGroup,
  IConversationListModel,
} from '../conversation-list.interface';
import {
  buildProjectGroups,
  filterConversations,
  sortConversations,
} from './conversation-list-helpers';

export class ConversationListModel implements IConversationListModel {
  loading = false;
  error?: string = undefined;
  projects: FolderProject[] = [];
  conversations: ConversationSummary[] = [];
  drafts: ConversationDraftItem[] = [];
  selectedProjectId?: string = undefined;
  searchQuery = '';
  activeConversationId?: string = undefined;
  activeDraftId?: string = undefined;
  expandedSections: Record<string, boolean> = {
    pinned: true,
    working: true,
    archived: false,
  };
  projectLimits: Record<string, number> = {};

  constructor() {
    makeAutoObservable(this);
  }

  get filteredConversations(): readonly ConversationSummary[] {
    return filterConversations(this.conversations, this.searchQuery, this.selectedProjectId);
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

  get projectGroups(): readonly ConversationProjectGroup[] {
    const visibleProjects = this.selectedProjectId
      ? this.projects.filter((project) => project.id === this.selectedProjectId)
      : this.projects;
    return buildProjectGroups(visibleProjects, this.filteredConversations, this.projectLimits);
  }
}
