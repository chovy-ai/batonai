import type {
  ConversationSummary,
  FolderProject,
  SidebarSectionExpansion,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  ConversationError,
  ConversationGroup,
  ConversationSection,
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
  pinnedProjectIds: readonly string[] = [];
  sectionExpansion: SidebarSectionExpansion = {};
  readonly returnedAt = new Map<string, number>();

  constructor(
    readonly delegation: (id: string) => { running: number; waiting: number } | undefined = () =>
      undefined,
  ) {
    makeAutoObservable(this, {
      delegation: false,
      summaries: observable.shallow,
      deleted: observable.shallow,
      error: observable.ref,
      projects: observable.shallow,
      hiddenProjectIds: observable.shallow,
      pinnedProjectIds: observable.shallow,
      sectionExpansion: observable.ref,
      returnedAt: observable.shallow,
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
      .filter(({ side, parentSessionId }) => !side && !parentSessionId)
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

  get sections(): readonly ConversationSection[] {
    const ids = this.ids;
    const groups = groupsFor(this.projects, ids, this.summaries, this.hiddenProjectIds, false);
    const completed: ConversationGroup[] = [];
    const working: ConversationGroup[] = [];
    let hasPendingInteraction = false;
    for (const { project, conversationIds } of groups) {
      const completedRows: ConversationSummary[] = [];
      const workingIds: string[] = [];
      for (const id of conversationIds) {
        const row = this.summaries.get(id);
        if (!row) {
          continue;
        }
        if (isWorking(row, this.delegation(id))) {
          workingIds.push(id);
          hasPendingInteraction ||=
            row.pendingInteractionCount > 0 || (this.delegation(id)?.waiting ?? 0) > 0;
        } else {
          completedRows.push(row);
        }
      }
      if (completedRows.length || (!project.isDefault && !conversationIds.length)) {
        const activity = (row: ConversationSummary) =>
          this.returnedAt.get(row.conversationId) ??
          Date.parse(row.lastTurnSentAt ?? row.createdAt);
        completedRows.sort(
          (a, b) => Number(b.pinned) - Number(a.pinned) || activity(b) - activity(a),
        );
        completed.push({
          project,
          conversationIds: completedRows.map((row) => row.conversationId),
        });
      }
      if (workingIds.length) {
        working.push({ project, conversationIds: workingIds });
      }
    }
    return [
      { kind: 'completed', groups: completed, hasPendingInteraction: false },
      { kind: 'working', groups: working, hasPendingInteraction },
      {
        kind: 'archived',
        groups: groupsFor(this.projects, ids, this.summaries, this.hiddenProjectIds, true),
        hasPendingInteraction: false,
      },
    ];
  }

  get hiddenProjects(): FolderProject[] {
    return this.projects.filter(({ id }) => this.hiddenProjectIds.has(id));
  }
}

export function isWorking(
  row: ConversationSummary,
  delegation?: { running: number; waiting: number },
): boolean {
  return (
    row.status === 'running' ||
    row.pendingInteractionCount > 0 ||
    row.queueCount > 0 ||
    (delegation?.running ?? 0) > 0 ||
    (delegation?.waiting ?? 0) > 0 ||
    (row.backgroundTasks ?? 0) > 0
  );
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
    if (!row || row.archived !== archived || row.side || row.parentSessionId) {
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
