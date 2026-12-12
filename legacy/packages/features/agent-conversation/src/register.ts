import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { IAgentConversationService } from './agent-conversation/agent-conversation.interface';
import { AgentConversationService } from './agent-conversation/impl/agent-conversation-service';
import { LoadProviderCatalogJob } from './agent-conversation/impl/load-provider-catalog-job';
import { RestoreModelPreferencesJob } from './agent-conversation/impl/restore-model-preferences-job';
import { StartConversationListJob } from './agent-conversation/impl/start-conversation-list-job';
import { IComposerService } from './composer/composer.interface';
import { ComposerService } from './composer/impl/composer-service';

type RequiredServices =
  | 'delegationBaseService'
  | 'sessionDraftDataService'
  | 'sessionBaseService'
  | 'instantiation'
  | 'providerDataService'
  | 'agentConversationDataService'
  | 'conversationDraftDataService'
  | 'conversationPresentationDataService'
  | 'fileDataService'
  | 'daemonStreamService'
  | 'hostFileService'
  | 'hostWebPreviewService';
type FeatureServices = (typeof agentConversationServiceIds)[number]['name'];
type FeatureRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | FeatureServices, FeatureServices>
>;

export const configureAgentConversationFeature: FeatureRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
      .register(IComposerService, ComposerService)
      .register(IAgentConversationService, AgentConversationService),
);

export const agentConversationServiceIds = [
  IAgentConversationService,
  // new:service:ids
  IComposerService,
] as const;
export const agentConversationJobs: readonly JobContribution[] = [
  [LifecyclePhase.Starting, RestoreModelPreferencesJob],
  [LifecyclePhase.Ready, StartConversationListJob],
  [LifecyclePhase.Ready, LoadProviderCatalogJob],
];
