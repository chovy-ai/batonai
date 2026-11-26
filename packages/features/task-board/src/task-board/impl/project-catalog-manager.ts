import { Disposable } from '@batonai/bedrock/dispose';
import {
  type CreateProjectInput,
  type DirectoryProbe,
  ITaskBoardDataService,
  type Project,
  type ProjectListPush,
  type ProjectResource,
  type ProjectResourceInput,
  type ProjectResourcePatch,
  type ProjectStatus,
  type UpdateProjectPatch,
} from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeTaskBoardError } from '../../common/task-board-error';
import { ProjectCatalogModel } from './project-catalog-model';

export class ProjectCatalogManager extends Disposable {
  static readonly deps = [ITaskBoardDataService, IDaemonStreamService] as const;
  readonly model = new ProjectCatalogModel();
  private readonly lifetime = new AbortController();
  private readonly buffer: Exclude<ProjectListPush, { readonly type: 'invalid' }>[] = [];
  private started = false;
  private confirmed = false;
  private reading = false;
  private refreshPending = false;
  private fullReloadPending = false;

  constructor(
    private readonly onProjectDeleted: (projectId: string) => void,
    private readonly data: ITaskBoardDataService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    runInAction(() => {
      this.model.status = 'loading';
      this.model.error = undefined;
    });
    const sub = this._register(this.data.subscribeProjects((push) => this.receive(push)));
    this._register(this.stream.onResync(async () => this.refresh(false)));
    void sub.ready.then((ready) => {
      if (ready && !this.lifetime.signal.aborted) {
        this.confirmed = true;
        void this.read(true);
      }
    });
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

  setQuery(query: string): void {
    runInAction(() => {
      this.model.query = query;
    });
  }

  setStatusFilter(status: ProjectStatus | 'all'): void {
    runInAction(() => {
      this.model.statusFilter = status;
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

  async refreshStats(projectIds?: readonly string[]): Promise<void> {
    const ids = projectIds ?? [...this.model.projects.keys()];
    if (ids.length === 0) {
      return;
    }
    try {
      const stats = await this.data.getProjectIssueStats(ids, this.lifetime.signal);
      if (this.lifetime.signal.aborted) {
        return;
      }
      runInAction(() => {
        for (const item of stats) {
          this.model.stats.set(item.projectId, item);
        }
      });
    } catch {
      // Non-fatal background stats refresh.
    }
  }

  async createProject(input: CreateProjectInput): Promise<Project> {
    const created = await this.data.createProject(input);
    runInAction(() => {
      this.upsertProject(created);
    });
    return created;
  }

  async updateProject(projectId: string, patch: UpdateProjectPatch): Promise<Project> {
    const updated = await this.data.updateProject(projectId, patch);
    runInAction(() => {
      this.upsertProject(updated);
    });
    return updated;
  }

  async archiveProject(projectId: string): Promise<Project> {
    const updated = await this.data.archiveProject(projectId);
    runInAction(() => {
      this.upsertProject(updated);
    });
    return updated;
  }

  async restoreProject(projectId: string): Promise<Project> {
    const updated = await this.data.restoreProject(projectId);
    runInAction(() => {
      this.upsertProject(updated);
    });
    return updated;
  }

  async deleteProject(projectId: string): Promise<void> {
    await this.data.deleteProject(projectId);
    runInAction(() => {
      this.model.projects.delete(projectId);
      this.model.stats.delete(projectId);
    });
    this.onProjectDeleted(projectId);
  }

  async probeDirectory(path: string): Promise<DirectoryProbe> {
    return this.data.probeDirectory(path, this.lifetime.signal);
  }

  async addProjectResource(
    projectId: string,
    input: ProjectResourceInput,
  ): Promise<ProjectResource> {
    const resource = await this.data.addProjectResource(projectId, input);
    await this.reloadProject(projectId);
    return resource;
  }

  async updateProjectResource(
    projectId: string,
    resourceId: string,
    patch: ProjectResourcePatch,
  ): Promise<ProjectResource> {
    const resource = await this.data.updateProjectResource(projectId, resourceId, patch);
    await this.reloadProject(projectId);
    return resource;
  }

  async deleteProjectResource(projectId: string, resourceId: string): Promise<void> {
    await this.data.deleteProjectResource(projectId, resourceId);
    await this.reloadProject(projectId);
  }

  private async reloadProject(projectId: string): Promise<void> {
    try {
      const fresh = await this.data.getProject(projectId, this.lifetime.signal);
      if (!this.lifetime.signal.aborted) {
        runInAction(() => {
          this.upsertProject(fresh);
        });
      }
    } catch {
      // Stream push will converge if direct read fails.
    }
  }

  private async read(full: boolean): Promise<void> {
    this.reading = true;
    const afterListSeq = full ? 0 : this.model.listSeq;
    try {
      const snapshot = await this.data.listProjects(
        this.model.includeArchived,
        afterListSeq,
        this.lifetime.signal,
      );
      if (this.lifetime.signal.aborted) {
        return;
      }
      runInAction(() => {
        if (full) {
          this.model.projects.clear();
          this.model.deleted.clear();
        }
        for (const project of snapshot.projects) {
          this.upsertProject(project);
        }
        this.model.listSeq = Math.max(this.model.listSeq, snapshot.listSeq);
        this.model.status = 'ready';
        this.model.error = undefined;
        this.drainBuffer();
      });
      void this.refreshStats();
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

  private receive(push: ProjectListPush): void {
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
  }

  private drainBuffer(): void {
    const queued = this.buffer.splice(0);
    for (const push of queued) {
      this.applyPush(push);
    }
  }

  private applyPush(push: Exclude<ProjectListPush, { readonly type: 'invalid' }>): void {
    if (push.type === 'project.summaries') {
      for (const project of push.projects) {
        this.upsertProject(project);
      }
      this.model.listSeq = Math.max(this.model.listSeq, push.listSeq);
      return;
    }
    const existing = this.model.projects.get(push.projectId);
    if (!existing || existing.listSeq <= push.listSeq) {
      this.model.projects.delete(push.projectId);
      this.model.stats.delete(push.projectId);
    }
    this.model.deleted.set(push.projectId, push.listSeq);
    this.model.listSeq = Math.max(this.model.listSeq, push.listSeq);
    this.onProjectDeleted(push.projectId);
  }

  private upsertProject(project: Project): void {
    const deletedSeq = this.model.deleted.get(project.projectId);
    if (deletedSeq !== undefined && project.listSeq <= deletedSeq) {
      return;
    }
    const existing = this.model.projects.get(project.projectId);
    if (existing && existing.listSeq > project.listSeq) {
      return;
    }
    this.model.projects.set(project.projectId, project);
  }

  override dispose(): void {
    this.lifetime.abort();
    this.buffer.length = 0;
    super.dispose();
  }
}
