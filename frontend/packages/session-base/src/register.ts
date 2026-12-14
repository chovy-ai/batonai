import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { ISessionBaseService } from './session-base/contract/session-base.interface';
import { SessionBaseService } from './session-base/internal/session-base-service';
import { ISessionComposerService } from './session-composer/contract/session-composer.interface';
import { SessionComposerService } from './session-composer/internal/session-composer-service';

type RequiredServices = 'fileDataService' | 'resourceDataService';
type ProvidedServices = (typeof sessionBaseServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configureSessionBase: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      .register(ISessionComposerService, SessionComposerService)
      .register(ISessionBaseService, SessionBaseService),
);

export const sessionBaseServiceIds = [ISessionBaseService, ISessionComposerService] as const;
