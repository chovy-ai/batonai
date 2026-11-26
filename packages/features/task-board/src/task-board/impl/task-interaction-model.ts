import type { Interaction } from '@batonai/data-service';
import type { IInteractionModel } from '@batonai/feature-agent-conversation';
import { makeAutoObservable, observable } from 'mobx';
import type { TaskBoardError } from '../task-board.interface';

export class TaskInteractionModel implements IInteractionModel {
  answering = false;
  error: TaskBoardError | undefined = undefined;

  constructor(public interaction: Interaction) {
    makeAutoObservable(this, { interaction: observable.ref, error: observable.ref });
  }
}
