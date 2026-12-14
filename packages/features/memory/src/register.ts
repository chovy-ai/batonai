import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IMemoryService } from './memory/contract/memory.interface';
import { MemoryService } from './memory/internal/memory-service';

type RequiredServices = 'agentDataService' | 'memoryDataService';
type ProvidedServices = (typeof memoryServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configureMemoryFeature: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) => registry.register(IMemoryService, MemoryService),
);

export const memoryServiceIds = [IMemoryService] as const;
