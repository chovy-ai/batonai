import { LifecycleJob, LifecyclePhase } from '@batonai/infra';

export class AppRenderJob extends LifecycleJob {
  static readonly deps = [] as const;
  protected readonly _name = 'app-render';

  constructor(private readonly render: () => void) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Render) {
      this.render();
    }
  }
}
