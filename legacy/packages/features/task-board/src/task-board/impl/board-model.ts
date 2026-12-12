import type {
  Agent,
  Issue,
  IssueLabel,
  IssueStatus,
  TaskBoardOpenMode,
  TaskPriority,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  BoardAssigneeFilter,
  BoardColumn,
  BoardSortBy,
  BoardViewMode,
  BoardViewPreset,
  ChildIssueProgress,
  IBoardModel,
  LoadStatus,
  TaskBoardError,
} from '../task-board.interface';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

export class BoardModel implements IBoardModel {
  statuses: IssueStatus[] = [];
  readonly labels = new Map<string, IssueLabel>();
  readonly agents = new Map<string, Agent>();
  readonly issues = new Map<string, Issue>();
  readonly deleted = new Map<string, number>();
  listSeq = 0;
  status: LoadStatus = 'idle';
  error: TaskBoardError | undefined = undefined;
  projectId: string | 'all' = 'all';
  viewPreset: BoardViewPreset = 'all';
  viewMode: BoardViewMode = 'board';
  onlyActiveAgents = false;
  openMode: TaskBoardOpenMode = 'peek';
  workPanelOpen = true;
  query = '';
  readonly priorities = new Set<TaskPriority>();
  assigneeFilter: BoardAssigneeFilter = 'all';
  readonly labelIds = new Set<string>();
  includeArchived = false;
  includeSubIssues = false;
  sortBy: BoardSortBy = 'position';
  readonly collapsedStatuses = new Set<string>();
  readonly lastReadAtByIssue = new Map<string, string>();
  selectedIssueId: string | undefined = undefined;
  peekIssueId: string | undefined = undefined;
  readonly selectedIds = new Set<string>();
  readonly movingIds = new Set<string>();

  constructor() {
    makeAutoObservable(this, {
      statuses: observable.shallow,
      labels: observable.shallow,
      agents: observable.shallow,
      issues: observable.shallow,
      deleted: observable.shallow,
      priorities: observable.shallow,
      labelIds: observable.shallow,
      collapsedStatuses: observable.shallow,
      lastReadAtByIssue: observable.shallow,
      selectedIds: observable.shallow,
      movingIds: observable.shallow,
      error: observable.ref,
    });
  }

  get visibleStatuses(): readonly IssueStatus[] {
    return this.statuses
      .filter((item) => !item.archivedAt)
      .slice()
      .sort((a, b) => a.position - b.position || a.key.localeCompare(b.key));
  }

  get orderedAgents(): readonly Agent[] {
    return [...this.agents.values()]
      .filter((agent) => !agent.archivedAt)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get availableLabels(): readonly IssueLabel[] {
    return [...this.labels.values()]
      .filter(
        (label) =>
          !label.projectId || this.projectId === 'all' || label.projectId === this.projectId,
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get pinnedIssues(): readonly Issue[] {
    const pinned: Issue[] = [];
    for (const issue of this.issues.values()) {
      if (!issue.archivedAt && issue.pinnedAt) {
        pinned.push(issue);
      }
    }
    return pinned.sort(
      (a, b) =>
        (b.pinnedAt ?? '').localeCompare(a.pinnedAt ?? '') ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
  }

  get childProgressByIssueId(): ReadonlyMap<string, ChildIssueProgress> {
    const doneStatuses = new Set<string>();
    for (const status of this.statuses) {
      if (status.category === 'done' || status.category === 'closed') {
        doneStatuses.add(status.key);
      }
    }
    const counts = new Map<string, { completed: number; total: number }>();
    for (const issue of this.issues.values()) {
      if (issue.archivedAt || !issue.parentIssueId) {
        continue;
      }
      const entry = counts.get(issue.parentIssueId) ?? { completed: 0, total: 0 };
      entry.total += 1;
      if (doneStatuses.has(issue.status)) {
        entry.completed += 1;
      }
      counts.set(issue.parentIssueId, entry);
    }
    return counts;
  }

  get unreadIssueIds(): ReadonlySet<string> {
    const unread = new Set<string>();
    for (const issue of this.issues.values()) {
      if (issue.archivedAt) {
        continue;
      }
      const lastReadAt = this.lastReadAtByIssue.get(issue.issueId);
      const isUnread =
        lastReadAt !== undefined
          ? issue.lastActivityAt > lastReadAt
          : Boolean(issue.activeTaskId || issue.creatorKind === 'agent');
      if (isUnread) {
        unread.add(issue.issueId);
      }
    }
    return unread;
  }

  get unreadCount(): number {
    return this.unreadIssueIds.size;
  }

  get activeAgentCount(): number {
    let count = 0;
    for (const issue of this.issues.values()) {
      if (!issue.archivedAt && issue.activeTaskId) {
        count += 1;
      }
    }
    return count;
  }

  get filteredIssues(): readonly Issue[] {
    const search = this.query.trim().toLowerCase();
    const unreadIds = this.viewPreset === 'unread' ? this.unreadIssueIds : undefined;
    const result: Issue[] = [];
    for (const issue of this.issues.values()) {
      if (!this.includeArchived && issue.archivedAt) {
        continue;
      }
      if (!this.includeSubIssues && issue.parentIssueId) {
        continue;
      }
      if (this.projectId !== 'all' && issue.projectId !== this.projectId) {
        continue;
      }
      if (!matchesPreset(issue, this.viewPreset, unreadIds)) {
        continue;
      }
      if (this.onlyActiveAgents && !issue.activeTaskId) {
        continue;
      }
      if (this.priorities.size > 0 && !this.priorities.has(issue.priority)) {
        continue;
      }
      if (!matchesAssignee(issue, this.assigneeFilter)) {
        continue;
      }
      if (
        this.labelIds.size > 0 &&
        !issue.labels.some((label) => this.labelIds.has(label.labelId))
      ) {
        continue;
      }
      if (search && !matchesSearch(issue, search)) {
        continue;
      }
      result.push(issue);
    }
    return result;
  }

  get columns(): readonly BoardColumn[] {
    const buckets = new Map<string, Issue[]>();
    for (const status of this.visibleStatuses) {
      buckets.set(status.key, []);
    }
    for (const issue of this.filteredIssues) {
      const list = buckets.get(issue.status);
      if (list) {
        list.push(issue);
      }
    }
    return this.visibleStatuses.map((status) => {
      const issues = sortIssues(buckets.get(status.key) ?? [], this.sortBy);
      return {
        status,
        issues,
        count: issues.length,
        collapsed: this.collapsedStatuses.has(status.key),
      };
    });
  }

  get filteredOrderedIssues(): readonly Issue[] {
    const ordered: Issue[] = [];
    for (const column of this.columns) {
      ordered.push(...column.issues);
    }
    return ordered;
  }

  get peekIssues(): readonly Issue[] {
    const issue = this.peekIssueId ? this.issues.get(this.peekIssueId) : undefined;
    return issue
      ? (this.columns.find((column) => column.status.key === issue.status)?.issues ?? [])
      : [];
  }

  get totalFilteredCount(): number {
    return this.filteredIssues.length;
  }

  get activeFilterCount(): number {
    let count = 0;
    if (this.query.trim()) {
      count++;
    }
    if (this.onlyActiveAgents) {
      count++;
    }
    if (this.priorities.size > 0) {
      count++;
    }
    if (this.assigneeFilter !== 'all') {
      count++;
    }
    if (this.labelIds.size > 0) {
      count++;
    }
    if (this.includeArchived) {
      count++;
    }
    if (this.includeSubIssues) {
      count++;
    }
    return count;
  }
}

function matchesPreset(
  issue: Issue,
  preset: BoardViewPreset,
  unreadIds: ReadonlySet<string> | undefined,
): boolean {
  switch (preset) {
    case 'all':
      return true;
    case 'my_issues':
      return issue.assigneeKind === 'user' || (!issue.assigneeKind && issue.creatorKind === 'user');
    case 'my_agents':
      return issue.assigneeKind === 'agent' || Boolean(issue.activeTaskId);
    case 'unread':
      return unreadIds?.has(issue.issueId) ?? false;
  }
}

function matchesAssignee(issue: Issue, filter: BoardAssigneeFilter): boolean {
  if (filter === 'all') {
    return true;
  }
  if (filter === 'unassigned') {
    return !issue.assigneeKind && !issue.assigneeId;
  }
  if (filter === 'agents') {
    return issue.assigneeKind === 'agent';
  }
  if (filter.startsWith('agent:')) {
    return issue.assigneeKind === 'agent' && issue.assigneeId === filter.slice(6);
  }
  if (filter.startsWith('user:')) {
    return issue.assigneeKind === 'user' && issue.assigneeId === filter.slice(5);
  }
  return true;
}

function matchesSearch(issue: Issue, search: string): boolean {
  const tag = `#${issue.number}`;
  return (
    issue.title.toLowerCase().includes(search) ||
    issue.description.toLowerCase().includes(search) ||
    tag.includes(search) ||
    issue.labels.some((label) => label.name.toLowerCase().includes(search))
  );
}

function sortIssues(issues: Issue[], sortBy: BoardSortBy): Issue[] {
  return issues.sort((a, b) => {
    switch (sortBy) {
      case 'priority': {
        const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (diff !== 0) {
          return diff;
        }
        return a.position - b.position || a.number - b.number;
      }
      case 'updated_at':
        return b.updatedAt.localeCompare(a.updatedAt) || a.position - b.position;
      case 'created_at':
        return b.createdAt.localeCompare(a.createdAt) || a.position - b.position;
      case 'position':
        return a.position - b.position || a.number - b.number;
    }
    return 0;
  });
}
