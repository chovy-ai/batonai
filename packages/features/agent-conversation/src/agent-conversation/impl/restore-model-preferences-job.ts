import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IAgentConversationService } from '../agent-conversation.interface';

export class RestoreModelPreferencesJob extends LifecycleJob {
  static readonly deps = [IAgentConversationService] as const;
  protected readonly _name = 'restore-conversation-model-preferences';

  constructor(private readonly conversations: IAgentConversationService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Starting) {
      this.conversations.restoreModelPreferences();
    }
  }
}
