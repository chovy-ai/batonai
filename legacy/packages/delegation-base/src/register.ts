import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { IDelegationBaseService } from './delegation-base/delegation-base.interface';
import { DelegationBaseService } from './delegation-base/impl/delegation-base-service';
import { StartDelegationJob } from './delegation-base/impl/start-delegation-job';

type RequiredServices = 'delegationDataService' | 'sessionBaseService' | 'daemonStreamService';
type Registration = ReturnType<
  typeof defineModule<
    RequiredServices,
    RequiredServices | 'delegationBaseService',
    'delegationBaseService'
  >
>;
export const configureDelegationBase: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry.register(IDelegationBaseService, DelegationBaseService),
);
export const delegationBaseServiceIds = [IDelegationBaseService] as const;
export const delegationBaseJobs: readonly JobContribution[] = [
  [LifecyclePhase.Ready, StartDelegationJob],
];
