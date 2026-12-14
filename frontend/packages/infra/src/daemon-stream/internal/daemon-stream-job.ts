import { LifecyclePhase } from '../../lifecycle/contract/lifecycle.interface';
import { LifecycleJob } from '../../lifecycle-job/lifecycle-job';
import { IDaemonStreamService } from '../contract/daemon-stream.interface';

export class DaemonStreamJob extends LifecycleJob {
  static readonly deps = [IDaemonStreamService] as const;
  protected readonly _name = 'daemon-stream';

  constructor(private readonly stream: IDaemonStreamService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.stream.start();
    }
  }
}
