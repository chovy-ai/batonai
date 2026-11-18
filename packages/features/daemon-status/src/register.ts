import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { IDaemonStatusService } from './daemon-status/daemon-status.interface';
import { DaemonStatusJob } from './daemon-status/impl/daemon-status-job';
import { DaemonStatusService } from './daemon-status/impl/daemon-status-service';

type RequiredServices = 'instantiation' | 'daemonInfoDataService' | 'daemonStreamService';
type FeatureServices = (typeof daemonStatusServiceIds)[number]['name'];
type FeatureRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | FeatureServices, FeatureServices>
>;

export const configureDaemonStatusFeature: FeatureRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
      .register(IDaemonStatusService, DaemonStatusService),
);

export const daemonStatusServiceIds = [
  IDaemonStatusService,
  // new:service:ids
] as const;

export const daemonStatusJobs: readonly JobContribution[] = [
  [LifecyclePhase.Ready, DaemonStatusJob],
];
