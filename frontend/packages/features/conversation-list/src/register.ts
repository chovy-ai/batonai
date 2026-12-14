import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { IConversationListService } from './conversation-list/contract/conversation-list.interface';
import { ConversationListService } from './conversation-list/internal/conversation-list-service';
import { ConversationListStartupJob } from './conversation-list/internal/conversation-list-startup-job';

type RequiredServices =
  | 'agentConversationDataService'
  | 'hostFileService'
  | 'conversationPresentationDataService'
  | 'daemonStreamService'
  | 'conversationDraftDataService';

type ProvidedServices = (typeof conversationListServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configureConversationListFeature: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry.register(IConversationListService, ConversationListService),
);

export const conversationListServiceIds = [IConversationListService] as const;

export const conversationListJobs: readonly JobContribution[] = [
  [LifecyclePhase.Ready, ConversationListStartupJob],
] as const;
