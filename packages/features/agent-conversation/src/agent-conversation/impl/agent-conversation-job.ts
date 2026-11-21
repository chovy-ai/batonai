import { getService, IInstantiationService } from '@batonai/bedrock/di';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IAgentConversationService } from '../agent-conversation.interface';
import type { AgentConversationService } from './agent-conversation-service';

export class AgentConversationJob extends LifecycleJob {
  static readonly deps = [IInstantiationService] as const;
  protected readonly _name = 'agent-conversation';

  constructor(private readonly instantiation: IInstantiationService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      const service = getService(
        this.instantiation,
        IAgentConversationService,
      ) as AgentConversationService;
      service.start();
    }
  }
}
