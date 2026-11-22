import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IAgentConversationService } from '../agent-conversation.interface';

export class LoadProviderCatalogJob extends LifecycleJob {
  static readonly deps = [IAgentConversationService] as const;
  protected readonly _name = 'load-provider-catalog';

  constructor(private readonly conversations: IAgentConversationService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.conversations.loadProviders();
    }
  }
}
