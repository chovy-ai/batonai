import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { MemoryService } from './memory/impl/memory-service';
import { IMemoryService } from './memory/memory.interface';

type RequiredServices = 'memoryDataService' | 'providerDataService';
type ProvidedServices = (typeof memoryServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configureMemoryFeature: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) => registry.register(IMemoryService, MemoryService),
);

export const memoryServiceIds = [IMemoryService] as const;
