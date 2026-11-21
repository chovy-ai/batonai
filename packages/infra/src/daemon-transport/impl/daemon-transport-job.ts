import { LifecyclePhase } from '../../lifecycle/lifecycle.interface';
import { LifecycleJob } from '../../lifecycle-job/lifecycle-job';
import { IDaemonTransportService } from '../daemon-transport.interface';

export class DaemonTransportJob extends LifecycleJob {
  static readonly deps = [IDaemonTransportService] as const;
  protected readonly _name = 'daemon-transport';

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Starting) {
      this.waitFor(phase, this.transport.start());
    }
  }
}
