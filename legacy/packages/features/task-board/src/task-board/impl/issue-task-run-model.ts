import type { IssueTask } from '@batonai/data-service';
import type { ISessionModel } from '@batonai/session-base';
import { makeAutoObservable, observable } from 'mobx';
import type {
  IIssueTaskRunModel,
  TaskBoardError,
  TaskBoardSyncState,
} from '../task-board.interface';

export class IssueTaskRunModel implements IIssueTaskRunModel {
  metadataError?: TaskBoardError;
  constructor(
    readonly taskId: string,
    readonly session: () => ISessionModel | undefined,
    public task?: IssueTask,
  ) {
    makeAutoObservable(this, {
      taskId: false,
      session: false,
      task: observable.ref,
      metadataError: observable.ref,
    });
  }
  get seq() {
    return this.session()?.seq ?? 0;
  }
  get turnIds() {
    return this.session()?.turnIds ?? [];
  }
  get turns(): ISessionModel['turns'] {
    return this.session()?.turns ?? new Map();
  }
  get items(): ISessionModel['items'] {
    return this.session()?.items ?? new Map();
  }
  get messages(): ISessionModel['messages'] {
    return this.session()?.messages ?? new Map();
  }
  get interactions(): ISessionModel['interactions'] {
    return this.session()?.interactions ?? new Map();
  }
  get hasOlderTurns() {
    return this.session()?.hasOlderTurns ?? false;
  }
  get loadingOlder() {
    return this.session()?.loadingOlder ?? false;
  }
  get olderError() {
    return this.session()?.olderError;
  }
  get sync(): TaskBoardSyncState {
    return this.metadataError
      ? { status: 'error', error: this.metadataError }
      : (this.session()?.sync ?? { status: 'loading' });
  }
  get error() {
    const sync = this.sync;
    return sync.status === 'error' ? sync.error : undefined;
  }
  get latestTurn() {
    const id = this.turnIds.at(-1);
    return id ? this.turns.get(id) : undefined;
  }
  get pendingInteractionIds(): readonly string[] {
    return [...this.interactions]
      .filter(([, model]) => model.interaction.status === 'pending')
      .map(([id]) => id);
  }
}
