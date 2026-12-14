import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IConversationService } from './conversation/contract/conversation.interface';
import { ConversationService } from './conversation/internal/conversation-service';

type RequiredServices =
  | 'agentConversationDataService'
  | 'providerDataService'
  | 'conversationDraftDataService'
  | 'conversationPresentationDataService'
  | 'delegationDataService'
  | 'skillDataService'
  | 'sessionBaseService'
  | 'sessionComposerService';

type ProvidedServices = (typeof conversationServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configureConversationFeature: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry.register(IConversationService, ConversationService),
);

export const conversationServiceIds = [IConversationService] as const;
