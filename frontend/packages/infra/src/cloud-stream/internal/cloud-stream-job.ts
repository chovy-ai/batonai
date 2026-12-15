import { LifecyclePhase } from '../../lifecycle';
import { LifecycleJob } from '../../lifecycle-job/lifecycle-job';
import { ICloudStreamService } from '../contract/cloud-stream.interface';

export class CloudStreamJob extends LifecycleJob {
  static readonly deps = [ICloudStreamService] as const;
  protected readonly _name = 'cloud-stream';

  constructor(private readonly stream: ICloudStreamService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.stream.start();
    }
  }
}
