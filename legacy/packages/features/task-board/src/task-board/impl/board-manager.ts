import { Disposable } from '@batonai/bedrock/dispose';
import {
  type BatchUpdateIssuesInput,
  type CreateIssueInput,
  type CreateLabelInput,
  IAgentDataService,
  type Issue,
  type IssueLabel,
  type IssueListPush,
  ITaskBoardDataService,
  ITaskBoardPresentationDataService,
  type TaskBoardOpenMode,
  type TaskPriority,
  type UpdateIssuePatch,
  type UpdateLabelPatch,
} from '@batonai/data-service';
import { DaemonRequestError, IDaemonStreamService, StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import { computeCardPosition } from '../../common/position';
import { describeTaskBoardError } from '../../common/task-board-error';
import type {
  BoardAssigneeFilter,
  BoardSortBy,
  BoardViewMode,
  BoardViewPreset,
} from '../task-board.interface';
import { BoardModel } from './board-model';

export class BoardManager extends Disposable {
  static readonly deps = [
    ITaskBoardDataService,
    ITaskBoardPresentationDataService,
    IAgentDataService,
    IDaemonStreamService,
  ] as const;
  readonly model = new BoardModel();
  private readonly lifetime = new AbortController();
  private readonly buffer: Exclude<IssueListPush, { readonly type: 'invalid' }>[] = [];
  private started = false;
  private confirmed = false;
  private reading = false;
  private refreshPending = false;
  private fullReloadPending = false;

  constructor(
    private readonly onIssueUpserted: (issue: Issue) => void,
    private readonly onIssueDeleted: (issueId: string) => void,
    private readonly onIssuesChanged: () => void,
    private readonly data: ITaskBoardDataService,
    private readonly presentation: ITaskBoardPresentationDataService,
    private readonly agentData: IAgentDataService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const prefs = this.presentation.readPreferences();
    runInAction(() => {
      this.model.openMode = prefs.openMode;
      this.model.workPanelOpen = prefs.workPanelOpen;
      this.model.collapsedStatuses.clear();
      for (const statusKey of prefs.collapsedStatuses) {
        this.model.collapsedStatuses.add(statusKey);
      }
      this.model.lastReadAtByIssue.clear();
      for (const [issueId, timestamp] of Object.entries(prefs.lastReadAtByIssue)) {
        this.model.lastReadAtByIssue.set(issueId, timestamp);
      }
      this.model.status = 'loading';
      this.model.error = undefined;
    });
    const sub = this._register(this.data.subscribeIssues((push) => this.receive(push)));
    this._register(this.stream.onResync(async () => this.refresh(false)));
    void sub.ready.then((ready) => {
      if (ready && !this.lifetime.signal.aborted) {
        this.confirmed = true;
        void this.read(true);
      }
    });
  }

  async refreshAgents(): Promise<void> {
    try {
      const agents = await this.agentData.listAgents(false, this.lifetime.signal);
      if (this.lifetime.signal.aborted) {
        return;
      }
      runInAction(() => {
        this.model.agents.clear();
        for (const agent of agents) {
          this.model.agents.set(agent.agentId, agent);
        }
      });
    } catch {
      // Agent catalog load is best-effort for board labels/avatars.
    }
  }

  async refresh(full = false): Promise<void> {
    if (!this.started) {
      this.start();
      return;
    }
    if (this.reading) {
      this.refreshPending = true;
      if (full) {
        this.fullReloadPending = true;
      }
      return;
    }
    await this.read(full);
  }

  handleProjectDeleted(projectId: string): void {
    runInAction(() => {
      if (this.model.projectId === projectId) {
        this.model.projectId = 'all';
      }
      for (const [id, label] of this.model.labels) {
        if (label.projectId === projectId) {
          this.model.labels.delete(id);
          this.model.labelIds.delete(id);
        }
      }
      for (const [id, issue] of this.model.issues) {
        if (issue.projectId === projectId) {
          this.model.issues.set(id, {
            ...issue,
            projectId: undefined,
            labels: issue.labels.filter((label) => label.projectId !== projectId),
          });
        }
      }
    });
  }

  syncIssue(issue: Issue): void {
    runInAction(() => {
      this.upsertIssue(issue, false);
    });
  }

  // --- Filter / sort / UI state ---

  setProjectScope(projectId: string | 'all'): void {
    runInAction(() => {
      this.model.projectId = projectId;
      for (const id of [...this.model.labelIds]) {
        const label = this.model.labels.get(id);
        if (label?.projectId && projectId !== 'all' && label.projectId !== projectId) {
          this.model.labelIds.delete(id);
        }
      }
    });
  }

  setQuery(query: string): void {
    runInAction(() => {
      this.model.query = query;
    });
  }

  togglePriority(priority: TaskPriority): void {
    runInAction(() => {
      if (this.model.priorities.has(priority)) {
        this.model.priorities.delete(priority);
      } else {
        this.model.priorities.add(priority);
      }
    });
  }

  setAssigneeFilter(filter: BoardAssigneeFilter): void {
    runInAction(() => {
      this.model.assigneeFilter = filter;
    });
  }

  toggleLabel(labelId: string): void {
    runInAction(() => {
      if (this.model.labelIds.has(labelId)) {
        this.model.labelIds.delete(labelId);
      } else {
        this.model.labelIds.add(labelId);
      }
    });
  }

  async setIncludeArchived(include: boolean): Promise<void> {
    if (this.model.includeArchived === include) {
      return;
    }
    runInAction(() => {
      this.model.includeArchived = include;
    });
    await this.refresh(true);
  }

  setIncludeSubIssues(include: boolean): void {
    runInAction(() => {
      this.model.includeSubIssues = include;
    });
  }

  setSortBy(sortBy: BoardSortBy): void {
    runInAction(() => {
      this.model.sortBy = sortBy;
    });
  }

  setViewPreset(preset: BoardViewPreset): void {
    runInAction(() => {
      this.model.viewPreset = preset;
    });
  }

  setViewMode(mode: BoardViewMode): void {
    runInAction(() => {
      this.model.viewMode = mode;
    });
  }

  setOnlyActiveAgents(onlyActive: boolean): void {
    runInAction(() => {
      this.model.onlyActiveAgents = onlyActive;
    });
  }

  setOpenMode(mode: TaskBoardOpenMode): void {
    runInAction(() => {
      this.model.openMode = mode;
    });
    this.persistPreferences();
  }

  setWorkPanelOpen(open: boolean): void {
    runInAction(() => {
      this.model.workPanelOpen = open;
    });
    this.persistPreferences();
  }

  toggleWorkPanel(): void {
    this.setWorkPanelOpen(!this.model.workPanelOpen);
  }

  clearFilters(): void {
    runInAction(() => {
      this.model.query = '';
      this.model.onlyActiveAgents = false;
      this.model.priorities.clear();
      this.model.assigneeFilter = 'all';
      this.model.labelIds.clear();
      this.model.includeSubIssues = false;
    });
  }

  toggleColumnCollapsed(statusKey: string): void {
    runInAction(() => {
      if (this.model.collapsedStatuses.has(statusKey)) {
        this.model.collapsedStatuses.delete(statusKey);
      } else {
        this.model.collapsedStatuses.add(statusKey);
      }
    });
    this.persistPreferences();
  }

  selectIssue(issueId?: string): void {
    runInAction(() => {
      this.model.selectedIssueId = issueId;
    });
  }

  openPeek(issueId: string): void {
    runInAction(() => {
      this.model.peekIssueId = issueId;
      this.model.selectedIssueId = issueId;
    });
    this.markIssueRead(issueId);
  }

  closePeek(): void {
    runInAction(() => {
      this.model.peekIssueId = undefined;
    });
  }

  navigatePeek(direction: 'previous' | 'next' | 'left' | 'right'): void {
    const currentId = this.model.peekIssueId;
    if (!currentId) {
      return;
    }
    const list = this.model.peekIssues;
    const index = list.findIndex((item) => item.issueId === currentId);
    if (index < 0) {
      return;
    }
    if (direction === 'left' || direction === 'right') {
      const columns = this.model.columns.filter(
        (column) => !column.collapsed && column.issues.length > 0,
      );
      const columnIndex = columns.findIndex((column) =>
        column.issues.some((issue) => issue.issueId === currentId),
      );
      const adjacent = columns[columnIndex + (direction === 'left' ? -1 : 1)];
      const target = adjacent?.issues[Math.min(index, adjacent.issues.length - 1)];
      if (target) {
        this.openPeek(target.issueId);
      }
      return;
    }
    const nextIndex = direction === 'previous' ? index - 1 : index + 1;
    const target = list[nextIndex];
    if (target) {
      this.openPeek(target.issueId);
    }
  }

  markIssueRead(issueId: string): void {
    const issue = this.model.issues.get(issueId);
    const nowIso = new Date().toISOString();
    const readAt = issue && issue.lastActivityAt > nowIso ? issue.lastActivityAt : nowIso;
    const prev = this.model.lastReadAtByIssue.get(issueId);
    if (prev && prev >= readAt) {
      return;
    }
    runInAction(() => {
      this.model.lastReadAtByIssue.set(issueId, readAt);
    });
    this.persistPreferences();
  }

  isIssueUnread(issueId: string): boolean {
    return this.model.unreadIssueIds.has(issueId);
  }

  setIssuePinned(issueId: string, pinned: boolean): Promise<Issue> {
    return this.updateIssue(issueId, { pinned });
  }

  private persistPreferences(): void {
    const lastReadAtByIssue: Record<string, string> = {};
    for (const [id, timestamp] of this.model.lastReadAtByIssue) {
      lastReadAtByIssue[id] = timestamp;
    }
    this.presentation.savePreferences({
      openMode: this.model.openMode,
      workPanelOpen: this.model.workPanelOpen,
      collapsedStatuses: [...this.model.collapsedStatuses],
      lastReadAtByIssue,
    });
  }

  toggleSelection(issueId: string): void {
    runInAction(() => {
      if (this.model.selectedIds.has(issueId)) {
        this.model.selectedIds.delete(issueId);
      } else {
        this.model.selectedIds.add(issueId);
      }
    });
  }

  clearSelection(): void {
    runInAction(() => {
      this.model.selectedIds.clear();
    });
  }

  // --- Issue CRUD & Drag-and-Drop ---

  async createIssue(input: CreateIssueInput): Promise<Issue> {
    const created = await this.data.createIssue(input);
    runInAction(() => {
      this.upsertIssue(created);
      if (!created.parentIssueId) {
        this.ensureIssueVisible(created);
      }
    });
    this.onIssuesChanged();
    return created;
  }

  private ensureIssueVisible(issue: Issue): void {
    const isVisible = () =>
      this.model.filteredIssues.some((item) => item.issueId === issue.issueId);
    if (isVisible()) {
      return;
    }
    if (this.model.projectId !== 'all' && issue.projectId !== this.model.projectId) {
      this.model.projectId = issue.projectId || 'all';
      if (isVisible()) {
        return;
      }
    }
    if (this.model.viewPreset !== 'all') {
      this.model.viewPreset = 'all';
      if (isVisible()) {
        return;
      }
    }
    this.model.query = '';
    this.model.onlyActiveAgents = false;
    this.model.priorities.clear();
    this.model.assigneeFilter = 'all';
    this.model.labelIds.clear();
  }

  async updateIssue(issueId: string, patch: UpdateIssuePatch): Promise<Issue> {
    try {
      const updated = await this.data.updateIssue(issueId, patch);
      runInAction(() => {
        this.upsertIssue(updated);
      });
      this.onIssuesChanged();
      return updated;
    } catch (error) {
      if (error instanceof DaemonRequestError && error.code === StatusCode.issueConflict) {
        await this.reloadSingleIssue(issueId);
      }
      throw error;
    }
  }

  async moveIssue(issueId: string, targetStatus: string, targetIndex: number): Promise<Issue> {
    const previous = this.model.issues.get(issueId);
    const column = this.model.columns.find((col) => col.status.key === targetStatus);
    const siblings = (column?.issues ?? []).filter((item) => item.issueId !== issueId);
    const position = computeCardPosition(
      siblings.map((item) => item.position),
      targetIndex,
    );

    if (previous) {
      runInAction(() => {
        this.model.movingIds.add(issueId);
        this.model.issues.set(issueId, {
          ...previous,
          status: targetStatus,
          position,
        });
      });
    }

    try {
      const updated = await this.data.moveIssue(
        issueId,
        targetStatus,
        position,
        previous?.revision,
      );
      runInAction(() => {
        this.model.movingIds.delete(issueId);
        this.upsertIssue(updated);
      });
      this.onIssuesChanged();
      return updated;
    } catch (error) {
      runInAction(() => {
        this.model.movingIds.delete(issueId);
        if (previous) {
          const current = this.model.issues.get(issueId);
          if (current && current.listSeq <= previous.listSeq) {
            this.model.issues.set(issueId, previous);
          }
        }
      });
      if (error instanceof DaemonRequestError && error.code === StatusCode.issueConflict) {
        await this.reloadSingleIssue(issueId);
      }
      throw error;
    }
  }

  async batchUpdateIssues(input: BatchUpdateIssuesInput): Promise<Issue[]> {
    const updated = await this.data.batchUpdateIssues(input);
    runInAction(() => {
      for (const issue of updated) {
        this.upsertIssue(issue);
      }
      this.model.selectedIds.clear();
    });
    this.onIssuesChanged();
    return updated;
  }

  async archiveIssue(issueId: string): Promise<Issue> {
    const updated = await this.data.archiveIssue(issueId);
    runInAction(() => {
      this.upsertIssue(updated);
      this.model.selectedIds.delete(issueId);
      if (!this.model.includeArchived && this.model.peekIssueId === issueId) {
        this.model.peekIssueId = undefined;
      }
    });
    this.onIssuesChanged();
    return updated;
  }

  async restoreIssue(issueId: string): Promise<Issue> {
    const updated = await this.data.restoreIssue(issueId);
    runInAction(() => {
      this.upsertIssue(updated);
    });
    this.onIssuesChanged();
    return updated;
  }

  async deleteIssue(issueId: string): Promise<void> {
    await this.data.deleteIssue(issueId);
    runInAction(() => {
      this.model.issues.delete(issueId);
      this.model.selectedIds.delete(issueId);
      if (this.model.selectedIssueId === issueId) {
        this.model.selectedIssueId = undefined;
      }
      if (this.model.peekIssueId === issueId) {
        this.model.peekIssueId = undefined;
      }
    });
    this.onIssueDeleted(issueId);
    this.onIssuesChanged();
  }

  // --- Labels ---

  async createLabel(input: CreateLabelInput): Promise<IssueLabel> {
    const created = await this.data.createLabel(input);
    runInAction(() => {
      this.model.labels.set(created.labelId, created);
    });
    return created;
  }

  async updateLabel(labelId: string, patch: UpdateLabelPatch): Promise<IssueLabel> {
    const updated = await this.data.updateLabel(labelId, patch);
    runInAction(() => {
      this.model.labels.set(updated.labelId, updated);
      for (const [id, issue] of this.model.issues) {
        if (issue.labels.some((item) => item.labelId === labelId)) {
          this.model.issues.set(id, {
            ...issue,
            labels: issue.labels.map((item) => (item.labelId === labelId ? updated : item)),
          });
        }
      }
    });
    return updated;
  }

  async deleteLabel(labelId: string): Promise<void> {
    await this.data.deleteLabel(labelId);
    runInAction(() => {
      this.model.labels.delete(labelId);
      this.model.labelIds.delete(labelId);
      for (const [id, issue] of this.model.issues) {
        if (issue.labels.some((item) => item.labelId === labelId)) {
          this.model.issues.set(id, {
            ...issue,
            labels: issue.labels.filter((item) => item.labelId !== labelId),
          });
        }
      }
    });
  }

  async setIssueLabels(issueId: string, labelIds: readonly string[]): Promise<Issue> {
    const updated = await this.data.setIssueLabels(issueId, labelIds);
    runInAction(() => {
      this.upsertIssue(updated);
    });
    return updated;
  }

  // --- Sync internals ---

  private async reloadSingleIssue(issueId: string): Promise<void> {
    try {
      const fresh = await this.data.getIssue(issueId, this.lifetime.signal);
      if (!this.lifetime.signal.aborted) {
        runInAction(() => {
          this.upsertIssue(fresh);
        });
      }
    } catch {
      // Ignore if issue was deleted concurrently.
    }
  }

  private async read(full: boolean): Promise<void> {
    this.reading = true;
    const afterListSeq = full ? 0 : this.model.listSeq;
    try {
      const [statuses, labels, snapshot] = await Promise.all([
        full || this.model.statuses.length === 0
          ? this.data.listStatuses(false, this.lifetime.signal)
          : Promise.resolve(undefined),
        full || this.model.labels.size === 0
          ? this.data.listLabels(undefined, this.lifetime.signal)
          : Promise.resolve(undefined),
        this.data.listIssues(
          { includeArchived: this.model.includeArchived, afterListSeq },
          this.lifetime.signal,
        ),
      ]);
      if (this.lifetime.signal.aborted) {
        return;
      }
      runInAction(() => {
        if (statuses) {
          this.model.statuses = statuses;
        }
        if (labels) {
          this.model.labels.clear();
          for (const label of labels) {
            this.model.labels.set(label.labelId, label);
          }
        }
        if (full) {
          this.model.issues.clear();
          this.model.deleted.clear();
        }
        for (const issue of snapshot.issues) {
          this.upsertIssue(issue);
        }
        this.model.listSeq = Math.max(this.model.listSeq, snapshot.listSeq);
        this.model.status = 'ready';
        this.model.error = undefined;
        this.drainBuffer();
      });
      if (full) {
        void this.refreshAgents();
      }
    } catch (error) {
      if (this.lifetime.signal.aborted) {
        return;
      }
      runInAction(() => {
        this.model.error = describeTaskBoardError(error);
        if (this.model.status === 'loading') {
          this.model.status = 'error';
        }
      });
    } finally {
      this.reading = false;
      if (this.refreshPending && !this.lifetime.signal.aborted) {
        const nextFull = this.fullReloadPending;
        this.refreshPending = false;
        this.fullReloadPending = false;
        void this.read(nextFull);
      }
    }
  }

  private receive(push: IssueListPush): void {
    if (this.lifetime.signal.aborted) {
      return;
    }
    if (push.type === 'invalid') {
      void this.refresh(true);
      return;
    }
    if (!this.confirmed || this.reading) {
      this.buffer.push(push);
      return;
    }
    runInAction(() => {
      this.applyPush(push);
    });
    this.onIssuesChanged();
  }

  private drainBuffer(): void {
    const queued = this.buffer.splice(0);
    for (const push of queued) {
      this.applyPush(push);
    }
  }

  private applyPush(push: Exclude<IssueListPush, { readonly type: 'invalid' }>): void {
    if (push.type === 'issue.summaries') {
      for (const issue of push.issues) {
        this.upsertIssue(issue);
        if (this.model.peekIssueId === issue.issueId) {
          this.markIssueRead(issue.issueId);
        }
      }
      this.model.listSeq = Math.max(this.model.listSeq, push.listSeq);
      return;
    }
    const existing = this.model.issues.get(push.issueId);
    if (!existing || existing.listSeq <= push.listSeq) {
      this.model.issues.delete(push.issueId);
      this.model.selectedIds.delete(push.issueId);
      if (this.model.selectedIssueId === push.issueId) {
        this.model.selectedIssueId = undefined;
      }
      if (this.model.peekIssueId === push.issueId) {
        this.model.peekIssueId = undefined;
      }
    }
    this.model.deleted.set(push.issueId, push.listSeq);
    this.model.listSeq = Math.max(this.model.listSeq, push.listSeq);
    this.onIssueDeleted(push.issueId);
  }

  private upsertIssue(issue: Issue, notify = true): void {
    const deletedSeq = this.model.deleted.get(issue.issueId);
    if (deletedSeq !== undefined && issue.listSeq <= deletedSeq) {
      return;
    }
    const existing = this.model.issues.get(issue.issueId);
    if (existing) {
      if (existing.listSeq > issue.listSeq) {
        return;
      }
      if (this.model.movingIds.has(issue.issueId) && issue.listSeq <= existing.listSeq) {
        return;
      }
    }
    this.model.issues.set(issue.issueId, issue);
    if (notify) {
      this.onIssueUpserted(issue);
    }
  }

  override dispose(): void {
    this.lifetime.abort();
    this.buffer.length = 0;
    super.dispose();
  }
}
