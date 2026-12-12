import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, type IDisposable } from '@batonai/bedrock/dispose';
import {
  type Answer,
  type BatchUpdateIssuesInput,
  type CreateCommentInput,
  type CreateIssueInput,
  type CreateLabelInput,
  type CreateProjectInput,
  type DirectoryProbe,
  type FileEdit,
  type FileRef,
  type FileUploadOptions,
  IFileDataService,
  type Issue,
  type IssueComment,
  type IssueLabel,
  type IssueTask,
  type IssueWorktreeStatus,
  ITaskBoardDataService,
  type Project,
  type ProjectResource,
  type ProjectResourceInput,
  type ProjectResourcePatch,
  type ProjectStatus,
  type TaskBoardOpenMode,
  type TaskPriority,
  type UpdateCommentPatch,
  type UpdateIssuePatch,
  type UpdateLabelPatch,
  type UpdateProjectPatch,
} from '@batonai/data-service';
import { IHostFileService } from '@batonai/infra';
import { describeTaskBoardError } from '../../common/task-board-error';
import type {
  BoardAssigneeFilter,
  BoardSortBy,
  BoardViewMode,
  BoardViewPreset,
  IBoardModel,
  IIssueCreateFilesModel,
  IIssueDetailModel,
  IIssueTaskRunModel,
  IProjectCatalogModel,
  ITaskBoardService,
  TaskBoardError,
} from '../task-board.interface';
import { BoardManager } from './board-manager';
import { IssueCreateFilesManager } from './issue-create-files-manager';
import { IssueDetailRetentionManager } from './issue-detail-retention-manager';
import { IssueTaskRunManager } from './issue-task-run-manager';
import { ProjectCatalogManager } from './project-catalog-manager';

export class TaskBoardService extends Disposable implements ITaskBoardService {
  static readonly deps = [
    IInstantiationService,
    IFileDataService,
    ITaskBoardDataService,
    IHostFileService,
  ] as const;
  declare readonly _serviceBrand: undefined;

  private readonly projectCatalog: ProjectCatalogManager;
  private readonly boardManager: BoardManager;
  private readonly detailRetention: IssueDetailRetentionManager;
  private readonly taskRuns: IssueTaskRunManager;
  private readonly createFilesManager: IssueCreateFilesManager;

  constructor(
    instantiation: IInstantiationService,
    private readonly files: IFileDataService,
    private readonly data: ITaskBoardDataService,
    private readonly hostFiles: IHostFileService,
  ) {
    super();
    this.createFilesManager = this._register(instantiation.createInstance(IssueCreateFilesManager));
    this.taskRuns = this._register(instantiation.createInstance(IssueTaskRunManager));
    this.projectCatalog = this._register(
      instantiation.createInstance(ProjectCatalogManager, (projectId: string) => {
        this.boardManager.handleProjectDeleted(projectId);
      }),
    );
    this.boardManager = this._register(
      instantiation.createInstance(
        BoardManager,
        (issue: Issue) => {
          this.detailRetention.syncIssue(issue);
        },
        (issueId: string) => {
          this.detailRetention.syncIssueDeleted(issueId);
        },
        () => {
          void this.projectCatalog.refreshStats();
        },
      ),
    );
    this.detailRetention = this._register(
      instantiation.createInstance(
        IssueDetailRetentionManager,
        (issue: Issue) => {
          this.boardManager.syncIssue(issue);
          if (this.detailRetention.isHeld(issue.issueId)) {
            this.boardManager.markIssueRead(issue.issueId);
          }
        },
        (task: IssueTask) => {
          this.taskRuns.syncTask(task);
        },
      ),
    );
  }

  get projects(): IProjectCatalogModel {
    return this.projectCatalog.model;
  }

  get createFiles(): IIssueCreateFilesModel {
    return this.createFilesManager.model;
  }
  addCreateFiles(files: readonly File[]): void {
    this.createFilesManager.add(files);
  }
  removeCreateFile(fileId: string): void {
    this.createFilesManager.remove(fileId);
  }
  clearCreateFiles(): void {
    this.createFilesManager.clear();
  }

  get board(): IBoardModel {
    return this.boardManager.model;
  }

  start(): void {
    this.projectCatalog.start();
    this.boardManager.start();
  }

  async refresh(): Promise<void> {
    await Promise.all([this.projectCatalog.refresh(true), this.boardManager.refresh(true)]);
  }

  describeError(error: unknown): TaskBoardError {
    return describeTaskBoardError(error);
  }

  // --- Projects ---

  setProjectQuery(query: string): void {
    this.projectCatalog.setQuery(query);
  }

  setProjectStatusFilter(status: ProjectStatus | 'all'): void {
    this.projectCatalog.setStatusFilter(status);
  }

  setProjectIncludeArchived(include: boolean): Promise<void> {
    return this.projectCatalog.setIncludeArchived(include);
  }

  refreshProjectStats(projectIds?: readonly string[]): Promise<void> {
    return this.projectCatalog.refreshStats(projectIds);
  }

  createProject(input: CreateProjectInput): Promise<Project> {
    return this.projectCatalog.createProject(input);
  }

  updateProject(projectId: string, patch: UpdateProjectPatch): Promise<Project> {
    return this.projectCatalog.updateProject(projectId, patch);
  }

  archiveProject(projectId: string): Promise<Project> {
    return this.projectCatalog.archiveProject(projectId);
  }

  restoreProject(projectId: string): Promise<Project> {
    return this.projectCatalog.restoreProject(projectId);
  }

  deleteProject(projectId: string): Promise<void> {
    return this.projectCatalog.deleteProject(projectId);
  }

  probeDirectory(path: string): Promise<DirectoryProbe> {
    return this.projectCatalog.probeDirectory(path);
  }

  chooseDirectory(): Promise<string | undefined> {
    return this.hostFiles.chooseDirectory();
  }

  refreshAgents(): Promise<void> {
    return this.boardManager.refreshAgents();
  }

  addProjectResource(projectId: string, input: ProjectResourceInput): Promise<ProjectResource> {
    return this.projectCatalog.addProjectResource(projectId, input);
  }

  updateProjectResource(
    projectId: string,
    resourceId: string,
    patch: ProjectResourcePatch,
  ): Promise<ProjectResource> {
    return this.projectCatalog.updateProjectResource(projectId, resourceId, patch);
  }

  deleteProjectResource(projectId: string, resourceId: string): Promise<void> {
    return this.projectCatalog.deleteProjectResource(projectId, resourceId);
  }

  // --- Board ---

  setBoardProjectScope(projectId: string | 'all'): void {
    this.boardManager.setProjectScope(projectId);
  }

  setBoardViewPreset(preset: BoardViewPreset): void {
    this.boardManager.setViewPreset(preset);
  }

  setBoardViewMode(mode: BoardViewMode): void {
    this.boardManager.setViewMode(mode);
  }

  setBoardOnlyActiveAgents(onlyActive: boolean): void {
    this.boardManager.setOnlyActiveAgents(onlyActive);
  }

  setBoardOpenMode(mode: TaskBoardOpenMode): void {
    this.boardManager.setOpenMode(mode);
  }

  setWorkPanelOpen(open: boolean): void {
    this.boardManager.setWorkPanelOpen(open);
  }

  toggleWorkPanel(): void {
    this.boardManager.toggleWorkPanel();
  }

  setBoardQuery(query: string): void {
    this.boardManager.setQuery(query);
  }

  toggleBoardPriority(priority: TaskPriority): void {
    this.boardManager.togglePriority(priority);
  }

  setBoardAssigneeFilter(filter: BoardAssigneeFilter): void {
    this.boardManager.setAssigneeFilter(filter);
  }

  toggleBoardLabel(labelId: string): void {
    this.boardManager.toggleLabel(labelId);
  }

  setBoardIncludeArchived(include: boolean): Promise<void> {
    return this.boardManager.setIncludeArchived(include);
  }

  setBoardIncludeSubIssues(include: boolean): void {
    this.boardManager.setIncludeSubIssues(include);
  }

  setBoardSortBy(sortBy: BoardSortBy): void {
    this.boardManager.setSortBy(sortBy);
  }

  clearBoardFilters(): void {
    this.boardManager.clearFilters();
  }

  toggleColumnCollapsed(statusKey: string): void {
    this.boardManager.toggleColumnCollapsed(statusKey);
  }

  selectIssue(issueId?: string): void {
    this.boardManager.selectIssue(issueId);
  }

  openPeek(issueId: string): void {
    this.boardManager.openPeek(issueId);
  }

  closePeek(): void {
    this.boardManager.closePeek();
  }

  navigatePeek(direction: 'previous' | 'next' | 'left' | 'right'): void {
    this.boardManager.navigatePeek(direction);
  }

  markIssueRead(issueId: string): void {
    this.boardManager.markIssueRead(issueId);
  }

  isIssueUnread(issueId: string): boolean {
    return this.boardManager.isIssueUnread(issueId);
  }

  setIssuePinned(issueId: string, pinned: boolean): Promise<Issue> {
    return this.boardManager.setIssuePinned(issueId, pinned);
  }

  toggleIssueSelection(issueId: string): void {
    this.boardManager.toggleSelection(issueId);
  }

  clearIssueSelection(): void {
    this.boardManager.clearSelection();
  }

  createIssue(input: CreateIssueInput): Promise<Issue> {
    return this.boardManager.createIssue(input);
  }

  updateIssue(issueId: string, patch: UpdateIssuePatch): Promise<Issue> {
    return this.boardManager.updateIssue(issueId, patch);
  }

  moveIssue(issueId: string, targetStatus: string, targetIndex: number): Promise<Issue> {
    return this.boardManager.moveIssue(issueId, targetStatus, targetIndex);
  }

  batchUpdateIssues(input: BatchUpdateIssuesInput): Promise<Issue[]> {
    return this.boardManager.batchUpdateIssues(input);
  }

  archiveIssue(issueId: string): Promise<Issue> {
    return this.boardManager.archiveIssue(issueId);
  }

  restoreIssue(issueId: string): Promise<Issue> {
    return this.boardManager.restoreIssue(issueId);
  }

  deleteIssue(issueId: string): Promise<void> {
    return this.boardManager.deleteIssue(issueId);
  }

  // --- Labels ---

  createLabel(input: CreateLabelInput): Promise<IssueLabel> {
    return this.boardManager.createLabel(input);
  }

  updateLabel(labelId: string, patch: UpdateLabelPatch): Promise<IssueLabel> {
    return this.boardManager.updateLabel(labelId, patch);
  }

  deleteLabel(labelId: string): Promise<void> {
    return this.boardManager.deleteLabel(labelId);
  }

  setIssueLabels(issueId: string, labelIds: readonly string[]): Promise<Issue> {
    return this.boardManager.setIssueLabels(issueId, labelIds);
  }

  // --- Issue Detail ---

  openIssue(issueId: string): IDisposable {
    return this.detailRetention.open(issueId);
  }

  issueDetail(issueId: string): IIssueDetailModel | undefined {
    return this.detailRetention.get(issueId)?.model;
  }

  async refreshIssueDetail(issueId: string): Promise<void> {
    await this.detailRetention.get(issueId)?.refresh();
  }

  createSubIssue(
    parentIssueId: string,
    input: Omit<CreateIssueInput, 'parentIssueId'>,
  ): Promise<Issue> {
    const detail = this.detailRetention.get(parentIssueId);
    if (detail) {
      return detail.createSubIssue(input);
    }
    return this.boardManager.createIssue({ ...input, parentIssueId });
  }

  addComment(input: CreateCommentInput): Promise<IssueComment> {
    const detail = this.detailRetention.get(input.issueId);
    if (detail) {
      return detail.addComment(input);
    }
    return this.data.createComment(input);
  }

  updateComment(
    issueId: string,
    commentId: string,
    patch: UpdateCommentPatch,
  ): Promise<IssueComment> {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      return detail.updateComment(commentId, patch);
    }
    return this.data.updateComment(commentId, patch);
  }

  deleteComment(issueId: string, commentId: string): Promise<void> {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      return detail.deleteComment(commentId);
    }
    return this.data.deleteComment(commentId);
  }

  resolveComment(issueId: string, commentId: string, resolved: boolean): Promise<IssueComment> {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      return detail.resolveComment(commentId, resolved);
    }
    return this.data.resolveComment(commentId, resolved);
  }

  uploadIssueFile(blob: Blob, options: FileUploadOptions): Promise<FileRef> {
    return this.files.upload(blob, options);
  }

  importIssueFile(path: string): Promise<FileRef> {
    return this.files.importFile(path);
  }

  fileUrl(fileId: string): string {
    return this.files.fileUrl(fileId);
  }

  runIssue(issueId: string): Promise<IssueTask> {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      return detail.runIssue();
    }
    return this.data.runIssue(issueId);
  }

  rerunIssue(issueId: string, freshSession = false): Promise<IssueTask> {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      return detail.rerunIssue(freshSession);
    }
    return this.data.rerunIssue(issueId, freshSession);
  }

  cancelIssueTask(issueId: string, taskId: string): Promise<IssueTask> {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      return detail.cancelTask(taskId);
    }
    return this.data.cancelIssueTask(taskId);
  }

  answerIssueInteraction(issueId: string, interactionId: string, answer: Answer): Promise<void> {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      return detail.answerInteraction(interactionId, answer);
    }
    return this.data.answerIssueInteraction(issueId, interactionId, answer);
  }

  inspectIssueWorktree(issueId: string): Promise<IssueWorktreeStatus> {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      return detail.inspectWorktree();
    }
    return this.data.inspectIssueWorktree(issueId);
  }

  removeIssueWorktree(issueId: string): Promise<void> {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      return detail.removeWorktree();
    }
    return this.data.removeIssueWorktree(issueId);
  }

  openIssueWorktree(issueId: string): void {
    const detail = this.detailRetention.get(issueId);
    if (detail) {
      void detail.openWorktree();
    }
  }

  // --- Task Runs ---

  openTaskRun(taskId: string, task?: IssueTask): IDisposable {
    return this.taskRuns.open(taskId, task);
  }

  taskRun(taskId: string): IIssueTaskRunModel | undefined {
    return this.taskRuns.get(taskId);
  }

  loadOlderTaskTurns(taskId: string): Promise<void> {
    return this.taskRuns.loadOlderTurns(taskId);
  }

  retryTaskRun(taskId: string): void {
    this.taskRuns.retry(taskId);
  }

  readTaskChange(taskId: string, seq: number, index: number): Promise<FileEdit> {
    return this.taskRuns.readChange(taskId, seq, index);
  }
}
