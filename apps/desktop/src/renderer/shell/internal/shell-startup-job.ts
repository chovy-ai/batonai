import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IShellService } from '../contract/shell.interface';

export class ShellStartupJob extends LifecycleJob {
  static readonly deps = [IShellService] as const;
  protected readonly _name = 'shell-startup';

  constructor(private readonly shell: IShellService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.shell.start();
    }
  }
}
