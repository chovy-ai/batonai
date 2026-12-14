import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { ISettingsService } from '../contract/settings.interface';

export class SettingsStartupJob extends LifecycleJob {
  static readonly deps = [ISettingsService] as const;
  protected readonly _name = 'settings-startup';

  constructor(private readonly settings: ISettingsService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Starting) {
      this.settings.start();
    }
  }
}
