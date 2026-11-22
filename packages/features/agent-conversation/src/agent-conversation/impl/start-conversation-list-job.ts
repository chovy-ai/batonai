import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IAgentConversationService } from '../agent-conversation.interface';

export class StartConversationListJob extends LifecycleJob {
  static readonly deps = [IAgentConversationService] as const;
  protected readonly _name = 'start-conversation-list';

  constructor(private readonly conversations: IAgentConversationService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.conversations.startListSync();
    }
  }
}
