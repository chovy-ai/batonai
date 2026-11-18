import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IDaemonInfoDataService } from './daemon-info-data/daemon-info-data.interface';
import { DaemonInfoDataService } from './daemon-info-data/impl/daemon-info-data-service';

type RequiredServices = 'instantiation' | 'daemonTransportService';
type DataServices = (typeof dataServiceIds)[number]['name'];
type DataRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | DataServices, DataServices>
>;

export const configureDataServices: DataRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
      .register(IDaemonInfoDataService, DaemonInfoDataService),
);

export const dataServiceIds = [
  IDaemonInfoDataService,
  // new:service:ids
] as const;
