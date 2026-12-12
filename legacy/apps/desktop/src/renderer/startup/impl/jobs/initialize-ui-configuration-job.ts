import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IUiConfigurationService } from '../../../ui-configuration/ui-configuration.interface';

export class InitializeUiConfigurationJob extends LifecycleJob {
  static readonly deps = [IUiConfigurationService] as const;
  protected readonly _name = 'initialize-ui-configuration';

  constructor(private readonly configuration: IUiConfigurationService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Starting) {
      this.configuration.initialize();
    }
  }
}
