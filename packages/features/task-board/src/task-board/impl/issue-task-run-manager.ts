import {
  Disposable,
  type IDisposable,
  MutableDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import {
  type FileEdit,
  type IssueTask,
  type IssueTaskEventsPush,
  ITaskBoardDataService,
} from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { observable, runInAction } from 'mobx';
import { describeTaskBoardError } from '../../common/task-board-error';
import { applyTaskEvent, applyTaskTurnContent } from './apply-task-event';
import { IssueTaskRunModel } from './issue-task-run-model';

const MAX_INACTIVE_RUNS = 20;
const TURN_PAGE_SIZE = 20;
const EVENT_PAGE_SIZE = 200;

interface RetainedRun {
  readonly model: IssueTaskRunModel;
  readonly connection: MutableDisposable<IDisposable>;
  holds: number;
  signal?: AbortSignal;
  confirmed: boolean;
  reading: boolean;
  loaded: boolean;
  buffered: IssueTaskEventsPush[];
}

export class IssueTaskRunManager extends Disposable {
  static readonly deps = [ITaskBoardDataService, IDaemonStreamService] as const;
  private readonly entries = observable.map<string, RetainedRun>({}, { deep: false });
  private readonly inactive = new Set<string>();

  constructor(
    private readonly data: ITaskBoardDataService,
    stream: IDaemonStreamService,
  ) {
    super();
    this._register(
      stream.onResync(async () => {
        for (const entry of this.entries.values()) {
          if (entry.holds > 0 && entry.signal && !entry.signal.aborted) {
            void this.catchUpEvents(entry, entry.signal);
          }
        }
      }),
    );
  }

  get(taskId: string): IssueTaskRunModel | undefined {
    return this.entries.get(taskId)?.model;
  }

  syncTask(task: IssueTask): void {
    const entry = this.entries.get(task.taskId);
    if (!entry) {
      return;
    }
    const previousStatus = entry.model.task?.status;
    runInAction(() => {
      entry.model.task = task;
    });
    // When a task starts executing or finishes, catch up any final events immediately.
    if (
      entry.holds > 0 &&
      entry.signal &&
      !entry.signal.aborted &&
      previousStatus !== task.status &&
      (task.status === 'running' ||
        task.status === 'completed' ||
        task.status === 'failed' ||
        task.status === 'cancelled')
    ) {
      void this.catchUpEvents(entry, entry.signal);
    }
  }

  open(taskId: string, task?: IssueTask): IDisposable {
    let entry = this.entries.get(taskId);
    if (!entry) {
      const connection = this._register(new MutableDisposable<IDisposable>());
      entry = {
        model: new IssueTaskRunModel(taskId, task),
        connection,
        holds: 0,
        confirmed: false,
        reading: false,
        loaded: false,
        buffered: [],
      };
      const created = entry;
      runInAction(() => {
        this.entries.set(taskId, created);
      });
    } else if (task) {
      const current = entry;
      runInAction(() => {
        current.model.task = task;
      });
    }
    this.inactive.delete(taskId);
    if (entry.holds++ === 0) {
      this.startRun(entry);
    }
    const retained = entry;
    return makeSafeDisposable(() => this.release(taskId, retained));
  }

  retry(taskId: string): void {
    const entry = this.entries.get(taskId);
    if (entry && entry.holds > 0 && entry.model.sync.status === 'error') {
      this.startRun(entry);
    }
  }

  async loadOlderTurns(taskId: string): Promise<void> {
    const entry = this.entries.get(taskId);
    if (!entry || entry.model.loadingOlder || !entry.model.hasOlderTurns) {
      return;
    }
    const oldestTurnId = entry.model.turnIds[0];
    const oldestTurn = oldestTurnId ? entry.model.turns.get(oldestTurnId) : undefined;
    const beforeIndex = oldestTurn?.turn.index ?? 0;
    runInAction(() => {
      entry.model.loadingOlder = true;
      entry.model.olderError = undefined;
    });
    try {
      const page = await this.data.listTaskTurns(taskId, beforeIndex, TURN_PAGE_SIZE, entry.signal);
      if (entry.signal?.aborted) {
        return;
      }
      runInAction(() => {
        for (const content of page.turns) {
          applyTaskTurnContent(entry.model, content);
        }
        entry.model.hasOlderTurns = page.hasOlderTurns;
      });
    } catch (error) {
      if (!entry.signal?.aborted) {
        runInAction(() => {
          entry.model.olderError = describeTaskBoardError(error);
        });
      }
    } finally {
      runInAction(() => {
        entry.model.loadingOlder = false;
      });
    }
  }

  async readChange(taskId: string, seq: number, index: number): Promise<FileEdit> {
    const entry = this.entries.get(taskId);
    return this.data.readTaskChange(taskId, seq, index, entry?.signal);
  }

  private startRun(entry: RetainedRun): void {
    const controller = new AbortController();
    entry.signal = controller.signal;
    entry.confirmed = false;
    runInAction(() => {
      entry.model.sync = { status: entry.loaded ? 'catching_up' : 'loading' };
      entry.model.error = undefined;
    });
    const sub = this.data.subscribeIssueTask(entry.model.taskId, (push) =>
      this.receive(entry, push),
    );
    entry.connection.value = makeSafeDisposable(() => {
      controller.abort();
      sub.dispose();
    });
    void sub.ready.then((ready) => {
      if (entry.signal !== controller.signal || controller.signal.aborted) {
        return;
      }
      if (!ready) {
        const error = { message: 'Failed to subscribe to task stream' };
        runInAction(() => {
          entry.model.sync = { status: 'error', error };
          entry.model.error = error;
        });
        return;
      }
      entry.confirmed = true;
      void this.syncInitial(entry, controller.signal);
    });
  }

  private async syncInitial(entry: RetainedRun, signal: AbortSignal): Promise<void> {
    entry.reading = true;
    try {
      const taskId = entry.model.taskId;
      const [task, turnPage] = await Promise.all([
        entry.model.task
          ? Promise.resolve(entry.model.task)
          : this.data.getIssueTask(taskId, signal),
        this.data.listTaskTurns(taskId, 0, TURN_PAGE_SIZE, signal),
      ]);
      if (entry.signal !== signal || signal.aborted) {
        return;
      }
      runInAction(() => {
        entry.model.task = task;
        for (const content of turnPage.turns) {
          applyTaskTurnContent(entry.model, content);
        }
        entry.model.hasOlderTurns = turnPage.hasOlderTurns;
        entry.loaded = true;
      });
      await this.catchUpEvents(entry, signal);
      if (entry.signal !== signal || signal.aborted) {
        return;
      }
      runInAction(() => {
        this.drainBuffer(entry);
        entry.model.sync = { status: 'live' };
        entry.model.error = undefined;
      });
    } catch (error) {
      if (entry.signal !== signal || signal.aborted) {
        return;
      }
      const described = describeTaskBoardError(error);
      runInAction(() => {
        entry.model.error = described;
        entry.model.sync = { status: 'error', error: described };
      });
    } finally {
      if (entry.signal === signal) {
        entry.reading = false;
      }
    }
  }

  private async catchUpEvents(entry: RetainedRun, signal: AbortSignal): Promise<void> {
    let afterSeq = entry.model.seq;
    let hasMore = true;
    while (hasMore) {
      const page = await this.data.listTaskEvents(
        entry.model.taskId,
        afterSeq,
        EVENT_PAGE_SIZE,
        signal,
      );
      if (entry.signal !== signal || signal.aborted) {
        return;
      }
      runInAction(() => {
        for (const event of page.events) {
          if (event.seq > entry.model.seq) {
            applyTaskEvent(entry.model, event);
          }
        }
        if (page.lastSeq > entry.model.seq) {
          entry.model.seq = page.lastSeq;
        }
      });
      if (!page.hasMore || page.lastSeq <= afterSeq) {
        hasMore = false;
      } else {
        afterSeq = page.lastSeq;
      }
    }
  }

  private receive(entry: RetainedRun, push: IssueTaskEventsPush): void {
    if (!entry.signal || entry.signal.aborted) {
      return;
    }
    if (push.type === 'invalid') {
      void this.catchUpEvents(entry, entry.signal);
      return;
    }
    if (!entry.confirmed || entry.reading) {
      entry.buffered.push(push);
      return;
    }
    runInAction(() => {
      for (const event of push.events) {
        if (event.seq > entry.model.seq) {
          applyTaskEvent(entry.model, event);
        }
      }
    });
  }

  private drainBuffer(entry: RetainedRun): void {
    const queued = entry.buffered.splice(0);
    for (const push of queued) {
      if (push.type === 'issue_task.events') {
        for (const event of push.events) {
          if (event.seq > entry.model.seq) {
            applyTaskEvent(entry.model, event);
          }
        }
      }
    }
  }

  private release(taskId: string, entry: RetainedRun): void {
    if (this.entries.get(taskId) !== entry || --entry.holds > 0) {
      return;
    }
    entry.connection.clear();
    entry.signal = undefined;
    entry.confirmed = false;
    entry.reading = false;
    entry.buffered = [];
    this.inactive.add(taskId);
    if (this.inactive.size > MAX_INACTIVE_RUNS) {
      const oldest = this.inactive.values().next().value;
      if (oldest !== undefined) {
        const evicted = this.entries.get(oldest);
        runInAction(() => {
          this.entries.delete(oldest);
        });
        this.inactive.delete(oldest);
        if (evicted) {
          this._store.delete(evicted.connection);
        }
      }
    }
  }

  override dispose(): void {
    runInAction(() => {
      this.entries.clear();
    });
    this.inactive.clear();
    super.dispose();
  }
}
