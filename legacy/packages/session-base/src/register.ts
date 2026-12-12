import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { SessionBaseService } from './session-base/impl/session-base-service';
import { ISessionBaseService } from './session-base/session-base.interface';

type RequiredServices =
  | 'instantiation'
  | 'fileDataService'
  | 'hostFileService'
  | 'daemonStreamService';
type SessionServices = (typeof sessionBaseServiceIds)[number]['name'];
type SessionRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | SessionServices, SessionServices>
>;
export const configureSessionBase: SessionRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
      .register(ISessionBaseService, SessionBaseService),
);
export const sessionBaseServiceIds = [
  // new:service:ids
  ISessionBaseService,
] as const;
