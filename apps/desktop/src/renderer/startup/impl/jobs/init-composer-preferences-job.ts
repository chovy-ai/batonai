import { IConversationPresentationDataService } from '@batonai/data-service';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { ISessionBaseService } from '@batonai/session-base';

export class InitComposerPreferencesJob extends LifecycleJob {
  static readonly deps = [ISessionBaseService, IConversationPresentationDataService] as const;
  protected readonly _name = 'init-composer-preferences';
  constructor(
    private readonly sessions: ISessionBaseService,
    private readonly data: IConversationPresentationDataService,
  ) {
    super();
  }
  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Starting) {
      this.sessions.initComposerPreferences(this.data);
    }
  }
}
