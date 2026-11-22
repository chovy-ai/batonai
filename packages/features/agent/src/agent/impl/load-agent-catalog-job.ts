import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IAgentService } from '../agent.interface';

export class LoadAgentCatalogJob extends LifecycleJob {
  static readonly deps = [IAgentService] as const;
  protected readonly _name = 'load-agent-catalog';

  constructor(private readonly agents: IAgentService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      void this.agents.loadProviderCatalog();
    }
  }
}
