import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IAppStorageService } from './app-storage';
import { AppStorageService } from './app-storage/internal/app-storage-service';
import { ICloudStreamService } from './cloud-stream';
import { CloudStreamJob } from './cloud-stream/internal/cloud-stream-job';
import { CloudStreamService } from './cloud-stream/internal/cloud-stream-service';
import { ICloudTransportService } from './cloud-transport';
import { CloudTransportService } from './cloud-transport/internal/cloud-transport-service';
import { IDaemonStreamService } from './daemon-stream';
import { DaemonStreamJob } from './daemon-stream/internal/daemon-stream-job';
import { DaemonStreamService } from './daemon-stream/internal/daemon-stream-service';
import { IDaemonTransportService } from './daemon-transport';
import { DaemonTransportJob } from './daemon-transport/internal/daemon-transport-job';
import { DaemonTransportService } from './daemon-transport/internal/daemon-transport-service';
import { ILifecycleService, type JobContribution, LifecyclePhase } from './lifecycle';
import { LifecycleService } from './lifecycle/internal/lifecycle-service';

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

export const configureInfraServices = (
  useBinaryFormat: boolean,
  cloudServerUrl = '',
  cloudAuthToken = '',
): InfraRegistration =>
  defineModule((registry: ServiceRegistry<RequiredServices>) =>
    configureLifecycle(registry)
      // new:service:register
      .registerWithArgs(ICloudTransportService, CloudTransportService, [
        cloudServerUrl,
        cloudAuthToken,
      ])
      .register(ICloudStreamService, CloudStreamService)
      .register(IAppStorageService, AppStorageService)
      .registerWithArgs(IDaemonTransportService, DaemonTransportService, [useBinaryFormat])
      .registerWithArgs(IDaemonStreamService, DaemonStreamService, [useBinaryFormat]),
  );

export const infraServiceIds = [
  IDaemonTransportService,
  IDaemonStreamService,
  ILifecycleService,
  // new:service:ids
  ICloudTransportService,
  ICloudStreamService,
  IAppStorageService,
] as const;

export const infraJobs: readonly JobContribution[] = [
  [LifecyclePhase.Starting, DaemonTransportJob],
  [LifecyclePhase.Ready, DaemonStreamJob],
  [LifecyclePhase.Ready, CloudStreamJob],
];
