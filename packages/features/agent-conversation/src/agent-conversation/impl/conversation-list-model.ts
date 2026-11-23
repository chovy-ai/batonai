import type { ConversationSummary, FolderProject } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  ConversationError,
  ConversationGroup,
  IConversationListModel,
} from '../agent-conversation.interface';

export class ConversationListModel implements IConversationListModel {
  summaries = new Map<string, ConversationSummary>();
  deleted = new Map<string, number>();
  listSeq = 0;
  status: IConversationListModel['status'] = 'loading';
  error?: ConversationError;
  projects: readonly FolderProject[] = [];
  hiddenProjectIds = new Set<string>();

  constructor() {
    makeAutoObservable(this, {
      summaries: observable.shallow,
      deleted: observable.shallow,
      error: observable.ref,
      projects: observable.shallow,
      hiddenProjectIds: observable.shallow,
    });
  }

  get ids(): string[] {
    return [...this.summaries.values()]
      .sort(
        (a, b) =>
          Number(a.archived) - Number(b.archived) ||
          Number(b.pinned) - Number(a.pinned) ||
          Date.parse(b.lastTurnSentAt ?? b.createdAt) -
            Date.parse(a.lastTurnSentAt ?? a.createdAt) ||
          a.conversationId.localeCompare(b.conversationId),
      )
      .map(({ conversationId }) => conversationId);
  }

  get referenceConversations(): readonly ConversationSummary[] {
    return [...this.summaries.values()]
      .filter(({ side, parentConversationId }) => !side && !parentConversationId)
      .sort(
        (a, b) =>
          Date.parse(b.lastTurnSentAt ?? b.createdAt) -
            Date.parse(a.lastTurnSentAt ?? a.createdAt) ||
          a.conversationId.localeCompare(b.conversationId),
      );
  }

  get defaultDirectory(): string | undefined {
    return this.projects.find(({ isDefault }) => isDefault)?.path;
  }

  get groups(): ConversationGroup[] {
    return groupsFor(this.projects, this.ids, this.summaries, this.hiddenProjectIds, false);
  }

  get archivedGroups(): ConversationGroup[] {
    return groupsFor(this.projects, this.ids, this.summaries, this.hiddenProjectIds, true);
  }

  get hiddenProjects(): FolderProject[] {
    return this.projects.filter(({ id }) => this.hiddenProjectIds.has(id));
  }
}

function groupsFor(
  catalog: readonly FolderProject[],
  ids: readonly string[],
  summaries: ReadonlyMap<string, ConversationSummary>,
  hidden: ReadonlySet<string>,
  archived: boolean,
): ConversationGroup[] {
  const projects = new Map(catalog.map((project) => [directoryKey(project.path), project]));
  const byId = new Map(catalog.map((project) => [project.id, project]));
  const fallback = catalog.find(({ isDefault }) => isDefault);
  const groups = new Map<string, { project: FolderProject; conversationIds: string[] }>();
  if (!archived) {
    for (const project of catalog) {
      if (!hidden.has(project.id)) {
        groups.set(project.id, { project, conversationIds: [] });
      }
    }
  }
  for (const id of ids) {
    const row = summaries.get(id);
    // Side and delegated conversations open from their source, not from the list.
    if (!row || row.archived !== archived || row.side || row.parentConversationId) {
      continue;
    }
    const assigned = row.projectId && byId.get(row.projectId);
    const project = (assigned || projects.get(directoryKey(row.cwd))) ??
      fallback ?? {
        id: row.cwd,
        path: row.cwd,
        title: row.cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? row.cwd,
        isDefault: false,
      };
    if (hidden.has(project.id)) {
      continue;
    }
    let group = groups.get(project.id);
    if (!group) {
      group = { project, conversationIds: [] };
      groups.set(project.id, group);
    }
    group.conversationIds.push(id);
  }
  return [...groups.values()];
}

function directoryKey(path: string): string {
  return path.replace(/[/\\]+$/, '') || path;
}
