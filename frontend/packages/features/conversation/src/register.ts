import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { IComposerService } from './composer';
import { ComposerService } from './composer/internal/composer-service';
import { IConversationService } from './conversation';
import { ConversationService } from './conversation/internal/conversation-service';
import { ConversationStartupJob } from './conversation/internal/conversation-startup-job';
import { IConversationListService } from './conversation-list';
import { ConversationListService } from './conversation-list/internal/conversation-list-service';
import { ConversationListStartupJob } from './conversation-list/internal/conversation-list-startup-job';
import { ISessionService } from './session';
import { SessionService } from './session/internal/session-service';

type RequiredServices =
  | 'instantiation'
  | 'agentConversationDataService'
  | 'hostFileService'
  | 'daemonStreamService'
  | 'providerDataService'
  | 'conversationDraftDataService'
  | 'conversationPresentationDataService'
  | 'delegationDataService'
  | 'skillDataService'
  | 'fileDataService'
  | 'resourceDataService';

type ProvidedServices = (typeof conversationServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configureConversationFeature: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      .register(IConversationListService, ConversationListService)
      .register(IComposerService, ComposerService)
      .register(ISessionService, SessionService)
      .register(IConversationService, ConversationService),
);

export const conversationServiceIds = [
  IConversationListService,
  IComposerService,
  ISessionService,
  IConversationService,
] as const;

export const conversationJobs: readonly JobContribution[] = [
  [LifecyclePhase.Ready, ConversationListStartupJob],
  [LifecyclePhase.Ready, ConversationStartupJob],
] as const;
