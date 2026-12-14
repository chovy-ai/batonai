import type { ConversationSummary, FolderProject } from '@batonai/data-service';
import type {
  ConversationItemStatus,
  ConversationProjectGroup,
  ConversationSearchResult,
  ProjectFolderStatusDot,
  SidebarConversationSortOrder,
  SidebarProjectSortOrder,
} from '../contract/conversation-list.interface';

export const DEFAULT_PROJECT_VISIBLE_LIMIT = 6;
export const ARCHIVED_INITIAL_LIMIT = 10;
export const ARCHIVED_PAGE_SIZE = 25;

export function deriveConversationStatus(summary: ConversationSummary): ConversationItemStatus {
  if (summary.pendingInteractionCount > 0) {
    return 'waiting';
  }
  if (summary.status === 'running') {
    return 'running';
  }
  if (summary.completion && summary.completion.seq > summary.readCompletionSeq) {
    return 'unread';
  }
  return 'ready';
}

export function deriveFolderStatusDot(
  items: readonly ConversationSummary[],
): ProjectFolderStatusDot | undefined {
  let hasUnread = false;
  let hasRunning = false;
  for (const item of items) {
    const status = deriveConversationStatus(item);
    if (status === 'waiting') {
      return 'waiting';
    }
    if (status === 'unread') {
      hasUnread = true;
    } else if (status === 'running') {
      hasRunning = true;
    }
  }
  if (hasUnread) {
    return 'unread';
  }
  if (hasRunning) {
    return 'running';
  }
  return undefined;
}

export function sortConversations(
  items: readonly ConversationSummary[],
  sortOrder: SidebarConversationSortOrder = 'updated_at',
): readonly ConversationSummary[] {
  return [...items].sort((left, right) => {
    const leftTime =
      sortOrder === 'created_at' ? left.createdAt : (left.lastTurnSentAt ?? left.updatedAt);
    const rightTime =
      sortOrder === 'created_at' ? right.createdAt : (right.lastTurnSentAt ?? right.updatedAt);
    if (leftTime !== rightTime) {
      return rightTime.localeCompare(leftTime);
    }
    return right.conversationId.localeCompare(left.conversationId);
  });
}

export function filterConversations(
  items: readonly ConversationSummary[],
  query: string,
  selectedProjectIds: readonly string[],
  sortOrder: SidebarConversationSortOrder = 'updated_at',
): readonly ConversationSummary[] {
  const normalized = query.trim().toLowerCase();
  const projectSet = selectedProjectIds.length > 0 ? new Set(selectedProjectIds) : null;
  return sortConversations(
    items.filter((item) => {
      if (item.parentSessionId) {
        return false;
      }
      if (projectSet && (!item.projectId || !projectSet.has(item.projectId))) {
        return false;
      }
      if (!normalized) {
        return true;
      }
      return (
        item.title.toLowerCase().includes(normalized) ||
        item.lastMessagePreview.toLowerCase().includes(normalized) ||
        item.cwd.toLowerCase().includes(normalized)
      );
    }),
    sortOrder,
  );
}

export function buildSearchResults(
  items: readonly ConversationSummary[],
  projects: readonly FolderProject[],
  query: string,
  selectedProjectIds: readonly string[],
): readonly ConversationSearchResult[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [];
  }
  const projectMap = new Map(projects.map((project) => [project.id, project]));
  const matched = filterConversations(items, query, selectedProjectIds);
  const activeResults: ConversationSearchResult[] = [];
  const archivedResults: ConversationSearchResult[] = [];

  for (const conversation of matched) {
    const project = conversation.projectId ? projectMap.get(conversation.projectId) : undefined;
    const titleHit = conversation.title.toLowerCase().includes(normalized);
    const previewHit = conversation.lastMessagePreview.toLowerCase().includes(normalized);
    const matchField: 'title' | 'preview' | 'cwd' = titleHit
      ? 'title'
      : previewHit
        ? 'preview'
        : 'cwd';
    const matchSnippet =
      matchField === 'preview'
        ? conversation.lastMessagePreview
        : matchField === 'cwd'
          ? conversation.cwd
          : conversation.lastMessagePreview || undefined;
    const entry: ConversationSearchResult = {
      conversation,
      projectTitle: project?.title,
      projectIconDataUrl: project?.iconDataUrl,
      matchField,
      matchSnippet,
    };
    if (conversation.archived) {
      archivedResults.push(entry);
    } else {
      activeResults.push(entry);
    }
  }
  return [...activeResults, ...archivedResults];
}

function resolveProjectTitle(project: FolderProject): string {
  const trimmed = project.title.trim();
  if (trimmed) {
    return trimmed;
  }
  const normalized = project.path.replace(/\/+$/, '');
  const base = normalized.split('/').pop();
  return base || 'Workspace';
}

export function normalizeFolderProject(project: FolderProject): FolderProject {
  return { ...project, title: resolveProjectTitle(project) };
}

export function sortVisibleProjects(
  projects: readonly FolderProject[],
  pinnedProjectIds: readonly string[],
  hiddenProjectIds: readonly string[],
): readonly FolderProject[] {
  const hiddenSet = new Set(hiddenProjectIds);
  const pinnedOrder = new Map(pinnedProjectIds.map((id, index) => [id, index]));
  return projects
    .filter((project) => !hiddenSet.has(project.id))
    .sort((left, right) => {
      const leftPin = pinnedOrder.get(left.id);
      const rightPin = pinnedOrder.get(right.id);
      if (leftPin !== undefined && rightPin !== undefined) {
        return leftPin - rightPin;
      }
      if (leftPin !== undefined) {
        return -1;
      }
      if (rightPin !== undefined) {
        return 1;
      }
      return 0;
    });
}

export function buildProjectGroups(
  projects: readonly FolderProject[],
  conversations: readonly ConversationSummary[],
  limits: Readonly<Record<string, number>>,
  pinnedProjectIds: readonly string[],
  projectSortOrder: SidebarProjectSortOrder = 'updated_at',
  conversationSortOrder: SidebarConversationSortOrder = 'updated_at',
): readonly ConversationProjectGroup[] {
  const pinnedSet = new Set(pinnedProjectIds);
  const byProject = new Map<string, ConversationSummary[]>();
  const unassigned: ConversationSummary[] = [];

  for (const conversation of conversations) {
    if (conversation.archived || conversation.pinned) {
      continue;
    }
    if (conversation.projectId) {
      const bucket = byProject.get(conversation.projectId) ?? [];
      bucket.push(conversation);
      byProject.set(conversation.projectId, bucket);
    } else {
      unassigned.push(conversation);
    }
  }

  const projectGroups: ConversationProjectGroup[] = [];
  for (const project of projects) {
    const items = sortConversations(byProject.get(project.id) ?? [], conversationSortOrder);
    if (items.length === 0 && !project.title.trim() && !project.path.trim()) {
      continue;
    }
    const limit = limits[project.id] ?? DEFAULT_PROJECT_VISIBLE_LIMIT;
    projectGroups.push({
      project: { ...project, title: resolveProjectTitle(project) },
      conversations: items.slice(0, limit),
      totalCount: items.length,
      hiddenCount: Math.max(0, items.length - limit),
      canShowLess:
        limit > DEFAULT_PROJECT_VISIBLE_LIMIT && items.length > DEFAULT_PROJECT_VISIBLE_LIMIT,
      statusDot: deriveFolderStatusDot(items),
      pinned: pinnedSet.has(project.id),
    });
  }

  const pinnedGroups = projectGroups.filter((group) => group.pinned);
  const regularGroups = projectGroups.filter((group) => !group.pinned);
  if (projectSortOrder === 'name') {
    regularGroups.sort((left, right) =>
      left.project.title.localeCompare(right.project.title, undefined, { sensitivity: 'base' }),
    );
  } else {
    regularGroups.sort((left, right) => {
      const leftLatest =
        left.conversations[0]?.lastTurnSentAt ?? left.conversations[0]?.updatedAt ?? '';
      const rightLatest =
        right.conversations[0]?.lastTurnSentAt ?? right.conversations[0]?.updatedAt ?? '';
      if (leftLatest !== rightLatest) {
        return rightLatest.localeCompare(leftLatest);
      }
      return 0;
    });
  }
  const groups: ConversationProjectGroup[] = [...pinnedGroups, ...regularGroups];

  if (unassigned.length > 0) {
    const fallbackProject: FolderProject = {
      id: '__unassigned__',
      path: '',
      title: 'Workspace',
      isDefault: false,
    };
    const items = sortConversations(unassigned, conversationSortOrder);
    const limit = limits[fallbackProject.id] ?? DEFAULT_PROJECT_VISIBLE_LIMIT;
    groups.push({
      project: fallbackProject,
      conversations: items.slice(0, limit),
      totalCount: items.length,
      hiddenCount: Math.max(0, items.length - limit),
      canShowLess:
        limit > DEFAULT_PROJECT_VISIBLE_LIMIT && items.length > DEFAULT_PROJECT_VISIBLE_LIMIT,
      statusDot: deriveFolderStatusDot(items),
      pinned: false,
    });
  }

  return groups;
}
