import type { IssueTask } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  IIssueTaskRunModel,
  TaskBoardError,
  TaskBoardSyncState,
} from '../task-board.interface';
import type { TaskInteractionModel } from './task-interaction-model';
import type { TaskItemModel } from './task-item-model';
import type { TaskMessageModel } from './task-message-model';
import type { TaskTurnModel } from './task-turn-model';

export class IssueTaskRunModel implements IIssueTaskRunModel {
  task: IssueTask | undefined = undefined;
  seq = 0;
  turnIds: string[] = [];
  readonly turns = new Map<string, TaskTurnModel>();
  readonly items = new Map<string, TaskItemModel>();
  readonly messages = new Map<string, TaskMessageModel>();
  readonly interactions = new Map<string, TaskInteractionModel>();
  hasOlderTurns = false;
  sync: TaskBoardSyncState = { status: 'loading' };
  error: TaskBoardError | undefined = undefined;
  olderError: TaskBoardError | undefined = undefined;
  loadingOlder = false;

  constructor(
    readonly taskId: string,
    task?: IssueTask,
  ) {
    this.task = task;
    makeAutoObservable(this, {
      taskId: false,
      task: observable.ref,
      turnIds: observable.shallow,
      turns: observable.shallow,
      items: observable.shallow,
      messages: observable.shallow,
      interactions: observable.shallow,
      sync: observable.ref,
      error: observable.ref,
      olderError: observable.ref,
    });
  }

  get latestTurn(): TaskTurnModel | undefined {
    const turnId = this.turnIds.at(-1);
    return turnId ? this.turns.get(turnId) : undefined;
  }

  get pendingInteractionIds(): readonly string[] {
    const pending: string[] = [];
    for (const [id, model] of this.interactions) {
      if (model.interaction.status === 'pending') {
        pending.push(id);
      }
    }
    return pending;
  }
}
