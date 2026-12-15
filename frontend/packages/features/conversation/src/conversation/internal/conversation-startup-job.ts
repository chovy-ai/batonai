import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IConversationService } from '../contract/conversation.interface';

export class ConversationStartupJob extends LifecycleJob {
  static readonly deps = [IConversationService] as const;
  protected readonly _name = 'conversation';

  constructor(private readonly conversation: IConversationService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.conversation.start();
    }
  }
}
