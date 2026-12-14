import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IConversationListService } from '../contract/conversation-list.interface';

export class ConversationListStartupJob extends LifecycleJob {
  static readonly deps = [IConversationListService] as const;
  protected readonly _name = 'conversation-list-startup';

  constructor(private readonly service: IConversationListService) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this.service.start();
    }
  }
}
