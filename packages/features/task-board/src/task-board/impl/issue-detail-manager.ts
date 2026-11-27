import {
  Disposable,
  type IDisposable,
  MutableDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import {
  type Answer,
  type CreateCommentInput,
  type CreateIssueInput,
  type FileRef,
  type FileUploadOptions,
  IFileDataService,
  type Issue,
  type IssueComment,
  type IssueDetailPush,
  type IssueTask,
  type IssueWorktreeStatus,
  ITaskBoardDataService,
  type UpdateCommentPatch,
} from '@batonai/data-service';
import { IHostFileService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeTaskBoardError } from '../../common/task-board-error';
import { IssueDetailModel } from './issue-detail-model';

export class IssueDetailManager extends Disposable {
  static readonly deps = [ITaskBoardDataService, IFileDataService, IHostFileService] as const;
  readonly model: IssueDetailModel;
  private readonly connection = this._register(new MutableDisposable<IDisposable>());
  private signal?: AbortSignal;
  private buffered: Exclude<IssueDetailPush, { readonly type: 'invalid' }>[] = [];
  private reading = false;
  private confirmed = false;
  private loaded = false;

  constructor(
    readonly issueId: string,
    private readonly onIssueUpdated: (issue: Issue) => void,
    private readonly onTaskUpdated: (task: IssueTask) => void,
    private readonly data: ITaskBoardDataService,
    private readonly files: IFileDataService,
    private readonly hostFiles: IHostFileService,
  ) {
    super();
    this.model = new IssueDetailModel(issueId);
  }

  start(): void {
    const controller = new AbortController();
    this.signal = controller.signal;
    this.confirmed = false;
    runInAction(() => {
      this.model.sync = { status: this.loaded ? 'catching_up' : 'loading' };
      if (!this.loaded) {
        this.model.status = 'loading';
      }
      this.model.error = undefined;
    });
    const sub = this.data.subscribeIssue(this.issueId, (push) => this.receive(push));
    this.connection.value = makeSafeDisposable(() => {
      controller.abort();
      sub.dispose();
    });
    void sub.ready.then((ready) => {
      if (this.signal !== controller.signal || controller.signal.aborted) {
        return;
      }
      if (!ready) {
        runInAction(() => {
          const error = { message: 'Failed to subscribe to issue updates' };
          this.model.sync = { status: 'error', error };
          this.model.error = error;
          if (!this.loaded) {
            this.model.status = 'error';
          }
        });
        return;
      }
      this.confirmed = true;
      void this.loadSnapshot(controller.signal);
    });
  }

  stop(): void {
    this.connection.clear();
    this.signal = undefined;
    this.confirmed = false;
    this.reading = false;
    this.buffered = [];
  }

  async refresh(): Promise<void> {
    if (!this.signal || this.signal.aborted) {
      return;
    }
    await this.loadSnapshot(this.signal);
  }

  syncExternalIssue(issue: Issue): void {
    runInAction(() => {
      if (issue.issueId === this.issueId) {
        if (!this.model.issue || issue.revision >= this.model.issue.revision) {
          this.model.issue = issue;
        }
        return;
      }
      if (issue.parentIssueId === this.issueId) {
        this.upsertSubIssue(issue);
        return;
      }
      const existingIndex = this.model.subIssues.findIndex(
        (item) => item.issueId === issue.issueId,
      );
      if (existingIndex >= 0) {
        this.model.subIssues.splice(existingIndex, 1);
      }
    });
  }

  syncExternalIssueDeleted(issueId: string): void {
    const existingIndex = this.model.subIssues.findIndex((item) => item.issueId === issueId);
    if (existingIndex >= 0) {
      runInAction(() => {
        this.model.subIssues.splice(existingIndex, 1);
      });
    }
  }

  async createSubIssue(input: Omit<CreateIssueInput, 'parentIssueId'>): Promise<Issue> {
    const created = await this.data.createIssue({
      ...input,
      parentIssueId: this.issueId,
      projectId: input.projectId ?? this.model.issue?.projectId,
    });
    runInAction(() => {
      this.upsertSubIssue(created);
    });
    this.onIssueUpdated(created);
    return created;
  }

  async addComment(input: CreateCommentInput): Promise<IssueComment> {
    runInAction(() => {
      this.model.commentSubmitting = true;
      this.model.error = undefined;
    });
    try {
      const created = await this.data.createComment(input);
      runInAction(() => {
        this.model.comments.set(created.commentId, created);
      });
      return created;
    } catch (error) {
      runInAction(() => {
        this.model.error = describeTaskBoardError(error);
      });
      throw error;
    } finally {
      runInAction(() => {
        this.model.commentSubmitting = false;
      });
    }
  }

  async updateComment(commentId: string, patch: UpdateCommentPatch): Promise<IssueComment> {
    const updated = await this.data.updateComment(commentId, patch);
    runInAction(() => {
      this.model.comments.set(updated.commentId, updated);
    });
    return updated;
  }

  async deleteComment(commentId: string): Promise<void> {
    await this.data.deleteComment(commentId);
    runInAction(() => {
      const existing = this.model.comments.get(commentId);
      if (existing) {
        const hasReplies = [...this.model.comments.values()].some(
          (item) => item.parentId === commentId,
        );
        if (!hasReplies) {
          this.model.comments.delete(commentId);
        }
      }
    });
  }

  async resolveComment(commentId: string, resolved: boolean): Promise<IssueComment> {
    const updated = await this.data.resolveComment(commentId, resolved);
    runInAction(() => {
      this.model.comments.set(updated.commentId, updated);
    });
    return updated;
  }

  async uploadFile(blob: Blob, options: FileUploadOptions): Promise<FileRef> {
    runInAction(() => {
      this.model.uploadingFiles = true;
    });
    try {
      return await this.files.upload(blob, options);
    } finally {
      runInAction(() => {
        this.model.uploadingFiles = false;
      });
    }
  }

  async importFile(path: string): Promise<FileRef> {
    runInAction(() => {
      this.model.uploadingFiles = true;
    });
    try {
      return await this.files.importFile(path);
    } finally {
      runInAction(() => {
        this.model.uploadingFiles = false;
      });
    }
  }

  async runIssue(): Promise<IssueTask> {
    return this.runTaskAction(() => this.data.runIssue(this.issueId));
  }

  async rerunIssue(freshSession = false): Promise<IssueTask> {
    return this.runTaskAction(() => this.data.rerunIssue(this.issueId, freshSession));
  }

  async cancelTask(taskId: string): Promise<IssueTask> {
    return this.runTaskAction(() => this.data.cancelIssueTask(taskId));
  }

  async answerInteraction(interactionId: string, answer: Answer): Promise<void> {
    await this.data.answerIssueInteraction(this.issueId, interactionId, answer);
  }

  async inspectWorktree(): Promise<IssueWorktreeStatus> {
    runInAction(() => {
      this.model.worktreeLoading = true;
    });
    try {
      const status = await this.data.inspectIssueWorktree(this.issueId, this.signal);
      runInAction(() => {
        this.model.worktree = status;
      });
      return status;
    } finally {
      runInAction(() => {
        this.model.worktreeLoading = false;
      });
    }
  }

  async openWorktree(): Promise<void> {
    if (this.model.worktreeOpening) {
      return;
    }
    runInAction(() => {
      this.model.worktreeOpening = true;
      this.model.worktreeOpenError = undefined;
    });
    try {
      const path = this.model.worktree?.worktreePath || this.model.issue?.worktreePath;
      if (!path) {
        throw new Error('No worktree directory is available');
      }
      await this.hostFiles.openDirectoryInEditor(path);
    } catch (error) {
      // This command reports its failure beside the worktree action, including on retry.
      runInAction(() => {
        this.model.worktreeOpenError = describeTaskBoardError(error);
      });
    } finally {
      runInAction(() => {
        this.model.worktreeOpening = false;
      });
    }
  }

  async removeWorktree(): Promise<void> {
    runInAction(() => {
      this.model.worktreeRemoving = true;
      this.model.error = undefined;
    });
    try {
      await this.data.removeIssueWorktree(this.issueId);
      runInAction(() => {
        this.model.worktree = { exists: false, worktreePath: '', branchName: '', dirtyFiles: 0 };
        if (this.model.issue) {
          this.model.issue = {
            ...this.model.issue,
            worktreePath: '',
            branchName: '',
          };
        }
      });
    } catch (error) {
      runInAction(() => {
        this.model.error = describeTaskBoardError(error);
      });
      throw error;
    } finally {
      runInAction(() => {
        this.model.worktreeRemoving = false;
      });
    }
  }

  private async runTaskAction(run: () => Promise<IssueTask>): Promise<IssueTask> {
    runInAction(() => {
      this.model.runningAction = true;
      this.model.error = undefined;
    });
    try {
      const task = await run();
      runInAction(() => {
        this.upsertTask(task);
      });
      this.onTaskUpdated(task);
      return task;
    } catch (error) {
      runInAction(() => {
        this.model.error = describeTaskBoardError(error);
      });
      throw error;
    } finally {
      runInAction(() => {
        this.model.runningAction = false;
      });
    }
  }

  private async loadSnapshot(signal: AbortSignal): Promise<void> {
    this.reading = true;
    try {
      const [issue, comments, activities, tasks, subIssuesSnap] = await Promise.all([
        this.data.getIssue(this.issueId, signal),
        this.data.listComments(this.issueId, signal),
        this.data.listActivities(this.issueId, signal),
        this.data.listIssueTasks(this.issueId, signal),
        this.data.listIssues({ parentIssueId: this.issueId, includeArchived: true }, signal),
      ]);
      if (this.signal !== signal || signal.aborted) {
        return;
      }
      runInAction(() => {
        this.model.issue = issue;
        this.model.comments.clear();
        for (const comment of comments) {
          this.model.comments.set(comment.commentId, comment);
        }
        this.model.activities = activities;
        this.model.tasks = tasks;
        this.model.subIssues = [...subIssuesSnap.issues].sort(
          (a, b) => a.position - b.position || a.number - b.number,
        );
        this.loaded = true;
        this.model.status = 'ready';
        this.model.sync = { status: 'live' };
        this.model.error = undefined;
        this.drainBuffer();
      });
      this.onIssueUpdated(issue);
      for (const task of tasks) {
        this.onTaskUpdated(task);
      }
      if (issue.worktreePath) {
        void this.inspectWorktree().catch(() => {
          // Worktree inspection is best-effort during snapshot load.
        });
      } else {
        runInAction(() => {
          this.model.worktree = undefined;
        });
      }
    } catch (error) {
      if (this.signal !== signal || signal.aborted) {
        return;
      }
      const described = describeTaskBoardError(error);
      runInAction(() => {
        this.model.error = described;
        this.model.sync = { status: 'error', error: described };
        if (!this.loaded) {
          this.model.status = 'error';
        }
      });
    } finally {
      this.reading = false;
    }
  }

  private receive(push: IssueDetailPush): void {
    if (!this.signal || this.signal.aborted) {
      return;
    }
    if (push.type === 'invalid') {
      void this.refresh();
      return;
    }
    if (!this.confirmed || this.reading) {
      this.buffered.push(push);
      return;
    }
    let updatedIssue: Issue | undefined;
    let updatedTask: IssueTask | undefined;
    runInAction(() => {
      const outcome = this.applyPush(push);
      updatedIssue = outcome.issue;
      updatedTask = outcome.task;
    });
    if (updatedIssue) {
      this.onIssueUpdated(updatedIssue);
      if (updatedIssue.worktreePath && !this.model.worktree?.exists) {
        void this.inspectWorktree().catch(() => {});
      }
    }
    if (updatedTask) {
      this.onTaskUpdated(updatedTask);
    }
  }

  private drainBuffer(): void {
    const queued = this.buffered.splice(0);
    for (const push of queued) {
      this.applyPush(push);
    }
  }

  private applyPush(push: Exclude<IssueDetailPush, { readonly type: 'invalid' }>): {
    issue?: Issue;
    task?: IssueTask;
  } {
    switch (push.type) {
      case 'issue.updated':
        if (!this.model.issue || push.issue.revision >= this.model.issue.revision) {
          this.model.issue = push.issue;
          return { issue: push.issue };
        }
        return {};
      case 'issue_comment.created':
      case 'issue_comment.updated':
        this.model.comments.set(push.comment.commentId, push.comment);
        return {};
      case 'issue_comment.deleted':
        this.model.comments.delete(push.commentId);
        return {};
      case 'issue_activity.created':
        if (!this.model.activities.some((item) => item.activityId === push.activity.activityId)) {
          this.model.activities.push(push.activity);
        }
        return {};
      case 'issue_task.updated':
        this.upsertTask(push.task);
        return { task: push.task };
    }
  }

  private upsertTask(task: IssueTask): void {
    const index = this.model.tasks.findIndex((item) => item.taskId === task.taskId);
    if (index >= 0) {
      this.model.tasks[index] = task;
    } else {
      this.model.tasks.unshift(task);
    }
  }

  private upsertSubIssue(issue: Issue): void {
    const index = this.model.subIssues.findIndex((item) => item.issueId === issue.issueId);
    if (index >= 0) {
      this.model.subIssues[index] = issue;
    } else {
      this.model.subIssues.push(issue);
    }
    this.model.subIssues.sort((a, b) => a.position - b.position || a.number - b.number);
  }

  override dispose(): void {
    this.stop();
    super.dispose();
  }
}
