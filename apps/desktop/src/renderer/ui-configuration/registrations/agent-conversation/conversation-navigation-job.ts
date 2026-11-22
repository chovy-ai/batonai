import { IAgentConversationService } from '@batonai/feature-agent-conversation';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { IUiConfigurationService } from '../../ui-configuration.interface';
import { conversationRoutes } from './conversation-routes';

export class ConversationNavigationJob extends LifecycleJob {
  static readonly deps = [IAgentConversationService, IUiConfigurationService] as const;
  protected readonly _name = 'conversation-navigation';

  constructor(
    private readonly conversations: IAgentConversationService,
    private readonly ui: IUiConfigurationService,
  ) {
    super();
  }

  protected _executePhase(phase: LifecyclePhase): void {
    if (phase === LifecyclePhase.Ready) {
      this._register(
        this.conversations.onDidCreateConversation((draftKey, conversationId) => {
          for (const tab of this.ui.model.tabs) {
            const scope = this.ui.getTabScope(tab.id);
            if (scope && this.conversations.landingDraftKey(scope) === draftKey) {
              this.conversations.renewLandingDraft(scope);
              if (tab.pageId === conversationRoutes.list) {
                this.ui.replacePage(tab.id, conversationRoutes.detail, { conversationId });
              }
              continue;
            }
            this.ui.remapPage(
              tab.id,
              { pageId: conversationRoutes.draft, params: { draftKey } },
              { pageId: conversationRoutes.detail, params: { conversationId } },
            );
          }
        }),
      );
    }
  }
}
