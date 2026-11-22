import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IAppStorageService } from './app-storage/app-storage.interface';
import { AppStorageService } from './app-storage/impl/app-storage-service';
import { IDaemonStreamService } from './daemon-stream/daemon-stream.interface';
import { DaemonStreamJob } from './daemon-stream/impl/daemon-stream-job';
import { DaemonStreamService } from './daemon-stream/impl/daemon-stream-service';
import { IDaemonTransportService } from './daemon-transport/daemon-transport.interface';
import { DaemonTransportJob } from './daemon-transport/impl/daemon-transport-job';
import { DaemonTransportService } from './daemon-transport/impl/daemon-transport-service';
import { LifecycleService } from './lifecycle/impl/lifecycle-service';
import {
  ILifecycleService,
  type JobContribution,
  LifecyclePhase,
} from './lifecycle/lifecycle.interface';

type RequiredServices = 'instantiation' | 'daemonEndpointService';
type InfraServices = (typeof infraServiceIds)[number]['name'];
type InfraRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | InfraServices, InfraServices>
>;

type LifecycleRegistration = ReturnType<
  typeof defineModule<'instantiation', 'instantiation' | 'lifecycleService', 'lifecycleService'>
>;

export const configureLifecycle: LifecycleRegistration = defineModule(
  (registry: ServiceRegistry<'instantiation'>) =>
    registry.register(ILifecycleService, LifecycleService),
);

export const configureInfraServices = (useBinaryFormat: boolean): InfraRegistration =>
  defineModule((registry: ServiceRegistry<RequiredServices>) =>
    configureLifecycle(registry)
      // new:service:register
      .register(IAppStorageService, AppStorageService)
      .registerWithArgs(IDaemonTransportService, DaemonTransportService, [useBinaryFormat])
      .registerWithArgs(IDaemonStreamService, DaemonStreamService, [useBinaryFormat]),
  );

export const infraServiceIds = [
  IDaemonTransportService,
  IDaemonStreamService,
  ILifecycleService,
  // new:service:ids
  IAppStorageService,
] as const;

export const infraJobs: readonly JobContribution[] = [
  [LifecyclePhase.Starting, DaemonTransportJob],
  [LifecyclePhase.Ready, DaemonStreamJob],
];
