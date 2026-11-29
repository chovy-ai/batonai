import {
  Disposable,
  type IDisposable,
  MutableDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import { type FileEdit, type IssueTask, ITaskBoardDataService } from '@batonai/data-service';
import { ISessionBaseService } from '@batonai/session-base';
import { observable, runInAction } from 'mobx';
import { describeTaskBoardError } from '../../common/task-board-error';
import { IssueTaskRunModel } from './issue-task-run-model';
import { taskSessionSource } from './task-session-source';

const MAX_INACTIVE_RUNS = 20;
interface RetainedRun {
  readonly model: IssueTaskRunModel;
  readonly connection: MutableDisposable<IDisposable>;
  holds: number;
  controller?: AbortController;
}
export class IssueTaskRunManager extends Disposable {
  static readonly deps = [ITaskBoardDataService, ISessionBaseService] as const;
  private readonly entries = observable.map<string, RetainedRun>({}, { deep: false });
  private readonly inactive = new Set<string>();
  constructor(
    private readonly data: ITaskBoardDataService,
    private readonly sessions: ISessionBaseService,
  ) {
    super();
  }
  get(taskId: string): IssueTaskRunModel | undefined {
    return this.entries.get(taskId)?.model;
  }
  syncTask(task: IssueTask): void {
    const entry = this.entries.get(task.taskId);
    if (!entry) {
      return;
    }
    const previousSession = entry.model.task?.sessionId;
    runInAction(() => {
      entry.model.task = task;
    });
    // A queued task can acquire an existing session whose cursor is already far ahead.
    if (previousSession !== task.sessionId) {
      if (entry.holds > 0) {
        this.sessions.refresh(this.key(task.taskId), true);
      } else {
        this.sessions.destroy(this.key(task.taskId));
      }
    }
  }
  open(taskId: string, task?: IssueTask): IDisposable {
    let entry = this.entries.get(taskId);
    if (!entry) {
      entry = {
        model: new IssueTaskRunModel(taskId, () => this.sessions.session(this.key(taskId)), task),
        connection: this._register(new MutableDisposable<IDisposable>()),
        holds: 0,
      };
      const created = entry;
      runInAction(() => {
        this.entries.set(taskId, created);
      });
    } else if (task) {
      this.syncTask(task);
    }
    this.inactive.delete(taskId);
    if (entry.holds++ === 0) {
      this.start(entry);
    }
    const retained = entry;
    return makeSafeDisposable(() => this.release(taskId, retained));
  }
  retry(taskId: string): void {
    const entry = this.entries.get(taskId);
    if (!entry?.holds) {
      return;
    }
    if (entry.model.metadataError) {
      this.start(entry);
    } else {
      this.sessions.retry(this.key(taskId));
    }
  }
  loadOlderTurns(taskId: string): Promise<void> {
    return this.sessions.loadOlder(this.key(taskId));
  }
  readChange(taskId: string, seq: number, index: number): Promise<FileEdit> {
    return this.data.readTaskChange(
      taskId,
      seq,
      index,
      this.entries.get(taskId)?.controller?.signal,
    );
  }
  private start(entry: RetainedRun): void {
    entry.controller?.abort();
    const controller = new AbortController();
    entry.controller = controller;
    runInAction(() => {
      entry.model.metadataError = undefined;
    });
    if (entry.model.task) {
      this.attach(entry, entry.model.task);
      return;
    }
    void this.data
      .getIssueTask(entry.model.taskId, controller.signal)
      .then((task) => {
        if (controller.signal.aborted) {
          return;
        }
        runInAction(() => {
          entry.model.task = task;
        });
        this.attach(entry, task);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          runInAction(() => {
            entry.model.metadataError = describeTaskBoardError(error);
          });
        }
      });
  }
  private attach(entry: RetainedRun, task: IssueTask): void {
    entry.connection.value = this.sessions.open(this.key(task.taskId), {
      source: taskSessionSource(task.taskId, task.issueId, this.data),
    });
  }
  private key(taskId: string): string {
    return `issue-task:${taskId}`;
  }
  private release(taskId: string, entry: RetainedRun): void {
    if (this.entries.get(taskId) !== entry || --entry.holds > 0) {
      return;
    }
    entry.controller?.abort();
    entry.connection.clear();
    this.inactive.add(taskId);
    if (this.inactive.size > MAX_INACTIVE_RUNS) {
      const oldest = this.inactive.values().next().value;
      if (oldest !== undefined) {
        const evicted = this.entries.get(oldest);
        runInAction(() => {
          this.entries.delete(oldest);
        });
        this.inactive.delete(oldest);
        this.sessions.destroy(this.key(oldest));
        if (evicted) {
          this._store.delete(evicted.connection);
        }
      }
    }
  }
  override dispose(): void {
    for (const [id, entry] of this.entries) {
      entry.controller?.abort();
      this.sessions.destroy(this.key(id));
    }
    runInAction(() => {
      this.entries.clear();
    });
    this.inactive.clear();
    super.dispose();
  }
}
