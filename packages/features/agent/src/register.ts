import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { IAgentService } from './agent/agent.interface';
import { AgentService } from './agent/impl/agent-service';
import { LoadAgentCatalogJob } from './agent/impl/load-agent-catalog-job';

type RequiredServices =
  | 'agentSessionDataService'
  | 'sessionDraftDataService'
  | 'sessionBaseService'
  | 'delegationBaseService'
  | 'daemonStreamService'
  | 'hostFileService'
  | 'instantiation'
  | 'agentDataService'
  | 'agentDraftDataService'
  | 'agentMemoryDataService'
  | 'agentPresentationDataService'
  | 'daemonInfoDataService'
  | 'fileDataService'
  | 'providerDataService'
  | 'skillDataService';
type FeatureServices = (typeof agentServiceIds)[number]['name'];
type FeatureRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | FeatureServices, FeatureServices>
>;

export const configureAgentFeature: FeatureRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
      .register(IAgentService, AgentService),
);

export const agentServiceIds = [
  IAgentService,
  // new:service:ids
] as const;
export const agentJobs: readonly JobContribution[] = [[LifecyclePhase.Ready, LoadAgentCatalogJob]];
