import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { ITaskBoardService } from '../task-board.interface';

export class StartTaskBoardJob extends LifecycleJob {
  static readonly deps = [ITaskBoardService] as const;
  protected readonly _name = 'start-task-board';

  constructor(private readonly taskBoard: ITaskBoardService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.taskBoard.start();
    }
  }
}
