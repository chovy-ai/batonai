import type {
  Issue,
  IssueActivity,
  IssueComment,
  IssueTask,
  IssueWorktreeStatus,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  CommentThread,
  IIssueDetailModel,
  LoadStatus,
  TaskBoardError,
  TaskBoardSyncState,
} from '../task-board.interface';

export class IssueDetailModel implements IIssueDetailModel {
  issue: Issue | undefined = undefined;
  subIssues: Issue[] = [];
  readonly comments = new Map<string, IssueComment>();
  activities: IssueActivity[] = [];
  tasks: IssueTask[] = [];
  worktree: IssueWorktreeStatus | undefined = undefined;
  worktreeLoading = false;
  worktreeRemoving = false;
  worktreeOpening = false;
  worktreeOpenError: TaskBoardError | undefined = undefined;
  status: LoadStatus = 'idle';
  sync: TaskBoardSyncState = { status: 'loading' };
  error: TaskBoardError | undefined = undefined;
  saving = false;
  commentSubmitting = false;
  uploadingFiles = false;
  runningAction = false;

  constructor(readonly issueId: string) {
    makeAutoObservable(this, {
      issueId: false,
      issue: observable.ref,
      subIssues: observable.shallow,
      comments: observable.shallow,
      activities: observable.shallow,
      tasks: observable.shallow,
      worktree: observable.ref,
      worktreeOpenError: observable.ref,
      sync: observable.ref,
      error: observable.ref,
    });
  }

  get orderedComments(): readonly IssueComment[] {
    return [...this.comments.values()].sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.commentId.localeCompare(b.commentId),
    );
  }

  get commentThreads(): readonly CommentThread[] {
    const repliesByParent = new Map<string, IssueComment[]>();
    const roots: IssueComment[] = [];
    for (const comment of this.orderedComments) {
      if (comment.parentId && this.comments.has(comment.parentId)) {
        const list = repliesByParent.get(comment.parentId) ?? [];
        list.push(comment);
        repliesByParent.set(comment.parentId, list);
      } else {
        roots.push(comment);
      }
    }
    return roots.map((root) => ({
      root,
      replies: repliesByParent.get(root.commentId) ?? [],
    }));
  }

  get activeTask(): IssueTask | undefined {
    const activeId = this.issue?.activeTaskId;
    if (activeId) {
      const matched = this.tasks.find((task) => task.taskId === activeId);
      if (matched) {
        return matched;
      }
    }
    return this.tasks.find(
      (task) =>
        task.status === 'running' || task.status === 'preparing' || task.status === 'queued',
    );
  }

  get latestTask(): IssueTask | undefined {
    return this.tasks[0];
  }

  get taskRunNumbers(): ReadonlyMap<string, number> {
    return new Map(this.tasks.map((task, index) => [task.taskId, this.tasks.length - index]));
  }

  get hasWorktree(): boolean {
    return Boolean(this.worktree?.exists || this.issue?.worktreePath);
  }
}
