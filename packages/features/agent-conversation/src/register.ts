import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { IAgentConversationService } from './agent-conversation/agent-conversation.interface';
import { AgentConversationJob } from './agent-conversation/impl/agent-conversation-job';
import { AgentConversationService } from './agent-conversation/impl/agent-conversation-service';
import { IComposerService } from './composer/composer.interface';
import { ComposerService } from './composer/impl/composer-service';

type RequiredServices =
  | 'instantiation'
  | 'providerDataService'
  | 'agentConversationDataService'
  | 'fileDataService'
  | 'daemonStreamService'
  | 'hostFileService';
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
  [LifecyclePhase.Ready, AgentConversationJob],
];
