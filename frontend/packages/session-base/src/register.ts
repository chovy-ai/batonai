import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { ISessionBaseService } from './session-base/contract/session-base.interface';
import { SessionBaseService } from './session-base/internal/session-base-service';

type RequiredServices = 'fileDataService' | 'resourceDataService';
type ProvidedServices = (typeof sessionBaseServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configureSessionBase: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry.register(ISessionBaseService, SessionBaseService),
);

export const sessionBaseServiceIds = [ISessionBaseService] as const;
