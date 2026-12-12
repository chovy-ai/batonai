import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IUiConfigurationService } from '../../../ui-configuration/ui-configuration.interface';

export class RestoreTabsJob extends LifecycleJob {
  static readonly deps = [IUiConfigurationService] as const;
  protected readonly _name = 'restore-tabs';

  constructor(private readonly configuration: IUiConfigurationService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.configuration.restoreTabs();
    }
  }
}
