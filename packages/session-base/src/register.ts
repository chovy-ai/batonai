import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { SessionBaseService } from './session-base/impl/session-base-service';
import { ISessionBaseService } from './session-base/session-base.interface';

type RequiredServices = 'fileDataService';
type ProvidedServices = (typeof sessionBaseServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configureSessionBase: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry.register(ISessionBaseService, SessionBaseService),
);

export const sessionBaseServiceIds = [ISessionBaseService] as const;
