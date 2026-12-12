import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import type { JobContribution } from '@batonai/infra';
import { PullRequestService } from './pull-request/impl/pull-request-service';
import { IPullRequestService } from './pull-request/pull-request.interface';

type RequiredServices =
  | 'instantiation'
  | 'agentConversationDataService'
  | 'githubAuthDataService'
  | 'githubRepoDataService'
  | 'githubPullRequestDataService'
  | 'pullRequestPresentationDataService';

type ProvidedServices = (typeof pullRequestServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configurePullRequestFeature: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry.register(IPullRequestService, PullRequestService),
);

export const pullRequestServiceIds = [IPullRequestService] as const;

export const pullRequestJobs: readonly JobContribution[] = [] as const;
