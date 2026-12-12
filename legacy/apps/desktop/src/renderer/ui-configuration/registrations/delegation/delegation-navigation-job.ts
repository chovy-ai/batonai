import { IDelegationBaseService } from '@batonai/delegation-base';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IUiConfigurationService } from '../../ui-configuration.interface';
export class DelegationNavigationJob extends LifecycleJob {
  static readonly deps = [IDelegationBaseService, IUiConfigurationService] as const;
  protected readonly _name = 'delegation-navigation';
  constructor(
    private readonly delegation: IDelegationBaseService,
    private readonly ui: IUiConfigurationService,
  ) {
    super();
  }
  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this._register(
        this.delegation.onOpenTask((taskId) => this.ui.navigatePage('delegation', { taskId })),
      );
    }
  }
}
