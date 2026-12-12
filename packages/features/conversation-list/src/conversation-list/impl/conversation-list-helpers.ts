import type { ConversationSummary, FolderProject } from '@batonai/data-service';
import type {
  ConversationItemStatus,
  ConversationProjectGroup,
} from '../conversation-list.interface';

export const DEFAULT_PROJECT_VISIBLE_LIMIT = 8;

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

export function sortConversations(
  items: readonly ConversationSummary[],
): readonly ConversationSummary[] {
  return [...items].sort((left, right) => {
    const leftTime = left.lastTurnSentAt ?? left.updatedAt;
    const rightTime = right.lastTurnSentAt ?? right.updatedAt;
    if (leftTime !== rightTime) {
      return rightTime.localeCompare(leftTime);
    }
    return right.conversationId.localeCompare(left.conversationId);
  });
}

export function filterConversations(
  items: readonly ConversationSummary[],
  query: string,
  projectId?: string,
): readonly ConversationSummary[] {
  const normalized = query.trim().toLowerCase();
  return sortConversations(
    items.filter((item) => {
      if (item.parentSessionId) {
        return false;
      }
      if (projectId && item.projectId !== projectId) {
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
  );
}

export function resolveProjectTitle(project: FolderProject): string {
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

export function buildProjectGroups(
  projects: readonly FolderProject[],
  conversations: readonly ConversationSummary[],
  limits: Readonly<Record<string, number>>,
): readonly ConversationProjectGroup[] {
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

  const groups: ConversationProjectGroup[] = [];
  for (const project of projects) {
    const items = sortConversations(byProject.get(project.id) ?? []);
    if (items.length === 0 && !project.title.trim() && !project.path.trim()) {
      continue;
    }
    const limit = limits[project.id] ?? DEFAULT_PROJECT_VISIBLE_LIMIT;
    groups.push({
      project: { ...project, title: resolveProjectTitle(project) },
      conversations: items.slice(0, limit),
      totalCount: items.length,
      hiddenCount: Math.max(0, items.length - limit),
    });
  }

  if (unassigned.length > 0) {
    const fallbackProject: FolderProject = {
      id: '__unassigned__',
      path: '',
      title: 'Workspace',
      isDefault: false,
    };
    const items = sortConversations(unassigned);
    const limit = limits[fallbackProject.id] ?? DEFAULT_PROJECT_VISIBLE_LIMIT;
    groups.push({
      project: fallbackProject,
      conversations: items.slice(0, limit),
      totalCount: items.length,
      hiddenCount: Math.max(0, items.length - limit),
    });
  }

  return groups;
}
