import type {
  ConversationSection,
  IConversationListModel,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { conversationMessages } from '../i18n';

export type ConversationSortMode = 'updated' | 'created' | 'title';
export type ConversationFilterMode = 'all' | 'unread' | 'claude' | 'codex' | 'antigravity';
export type ConversationGroupMode = 'status' | 'none';

export interface FlatSessionEntry {
  readonly id: string;
  readonly title: string;
  readonly projectTitle: string;
  readonly projectPath: string;
  readonly projectIconDataUrl?: string;
  readonly isDefaultProject: boolean;
  readonly pinned: boolean;
  readonly updatedAt: number;
  readonly createdAt: number;
}

export interface PartitionedSessionEntries {
  readonly completedItems: readonly FlatSessionEntry[];
  readonly pinnedItems: readonly FlatSessionEntry[];
  readonly workingItems: readonly FlatSessionEntry[];
  readonly archivedItems: readonly FlatSessionEntry[];
}

function compareEntries(sortMode: ConversationSortMode) {
  return (a: FlatSessionEntry, b: FlatSessionEntry): number => {
    const pinDiff = Number(b.pinned) - Number(a.pinned);
    if (pinDiff !== 0) {
      return pinDiff;
    }
    if (sortMode === 'created') {
      return b.createdAt - a.createdAt;
    }
    if (sortMode === 'title') {
      return a.title.localeCompare(b.title, conversationMessages.getLocale());
    }
    return b.updatedAt - a.updatedAt;
  };
}

function matchesFilter(
  summary: NonNullable<ReturnType<IConversationListModel['summaries']['get']>>,
  filterMode: ConversationFilterMode,
): boolean {
  if (filterMode === 'all') {
    return true;
  }
  if (filterMode === 'unread') {
    return Boolean(summary.completion && summary.completion.seq > summary.readCompletionSeq);
  }
  return summary.provider === filterMode;
}

function addGroupEntries(
  target: Map<string, FlatSessionEntry>,
  pinned: Map<string, FlatSessionEntry> | undefined,
  params: {
    readonly ids: readonly string[];
    readonly summaries: IConversationListModel['summaries'];
    readonly projectTitle: string;
    readonly projectPath: string;
    readonly projectIconDataUrl?: string;
    readonly isDefaultProject: boolean;
    readonly filterMode: ConversationFilterMode;
    readonly search: string;
  },
): void {
  for (const id of params.ids) {
    if (target.has(id)) {
      continue;
    }
    const summary = params.summaries.get(id);
    if (!summary || !matchesFilter(summary, params.filterMode)) {
      continue;
    }
    const title = conversationTitle(summary.title);
    if (
      params.search &&
      ![title, summary.lastMessagePreview, summary.cwd, params.projectTitle].some((text) =>
        text.toLocaleLowerCase().includes(params.search),
      )
    ) {
      continue;
    }
    const createdAt = Date.parse(summary.createdAt) || 0;
    const bucket = summary.pinned && pinned ? pinned : target;
    bucket.set(id, {
      id,
      title,
      projectTitle: params.projectTitle,
      projectPath: params.projectPath,
      projectIconDataUrl: params.projectIconDataUrl,
      isDefaultProject: params.isDefaultProject,
      pinned: summary.pinned === true,
      updatedAt: Date.parse(summary.updatedAt || summary.createdAt) || createdAt,
      createdAt,
    });
  }
}

export function collectSectionEntries(
  sections: readonly ConversationSection[],
  summaries: IConversationListModel['summaries'],
  options: {
    readonly projectFilter?: string;
    readonly sortMode: ConversationSortMode;
    readonly filterMode: ConversationFilterMode;
    readonly groupMode: ConversationGroupMode;
    readonly query?: string;
    readonly unassignedProjectTitle?: string;
  },
): PartitionedSessionEntries {
  const buckets = {
    completed: new Map<string, FlatSessionEntry>(),
    working: new Map<string, FlatSessionEntry>(),
    archived: new Map<string, FlatSessionEntry>(),
  };
  const pinned = new Map<string, FlatSessionEntry>();
  const search = options.query?.trim().toLocaleLowerCase() ?? '';
  const visibleSections = sections.filter(({ kind }) => kind !== 'archived' || !search);
  const fallbackTitle =
    options.unassignedProjectTitle ?? conversationMessages.t('unassignedProject');

  for (const section of visibleSections) {
    const targetKind =
      options.groupMode === 'none' && section.kind === 'working' ? 'completed' : section.kind;
    const target = buckets[targetKind];
    for (const group of section.groups) {
      if (options.projectFilter && group.project.id !== options.projectFilter) {
        continue;
      }
      const projectTitle = group.project.isDefault
        ? fallbackTitle
        : group.project.title || fallbackTitle;
      addGroupEntries(
        target,
        options.groupMode === 'status' && section.kind !== 'archived' ? pinned : undefined,
        {
          ids: group.conversationIds,
          summaries,
          projectTitle,
          projectPath: group.project.path,
          projectIconDataUrl: group.project.iconDataUrl,
          isDefaultProject: group.project.isDefault,
          filterMode: options.filterMode,
          search,
        },
      );
    }
  }

  const comparator = compareEntries(options.sortMode);
  return {
    completedItems: [...buckets.completed.values()].sort(comparator),
    pinnedItems: [...pinned.values()].sort(comparator),
    workingItems: [...buckets.working.values()].sort(comparator),
    archivedItems: [...buckets.archived.values()].sort(comparator),
  };
}
