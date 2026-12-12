import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IDaemonStatusService } from '../daemon-status.interface';

export class DaemonStatusJob extends LifecycleJob {
  static readonly deps = [IDaemonStatusService] as const;
  protected readonly _name = 'daemon-status';

  constructor(private readonly status: IDaemonStatusService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.status.start();
    }
  }
}
