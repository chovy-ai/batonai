import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IDelegationBaseService } from '../delegation-base.interface';
export class StartDelegationJob extends LifecycleJob {
  static readonly deps = [IDelegationBaseService] as const;
  protected readonly _name = 'start-delegation';
  constructor(private readonly delegation: IDelegationBaseService) {
    super();
  }
  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.delegation.start();
    }
  }
}
