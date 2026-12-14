export type { BrandedService, ServiceIdentifier, ServicesAccessor } from './base';
export { createServiceId } from './base';

export { SyncDescriptor } from './descriptor';
// alias进行历史命名兼容
export {
  getService,
  InstantiationErrorType,
  InstantiationService,
  InstantiationService as ContainerService,
} from './instantiation-service';
export type { GetLeadingNonServiceArgs } from './instantiation-service.interface';
export {
  IInstantiationService,
  IInstantiationService as IContainerService,
} from './instantiation-service.interface';
export { makeLazyServiceIdleLoad } from './lazy/idle-load';
export type { ILazyServiceLoader } from './lazy/lazy-service';
export { LazyServiceLoader } from './lazy/lazy-service';
export type { LazyService } from './lazy/type';
export type { IServiceCollection } from './service-collection';
export { ServiceCollection } from './service-collection';
export { ServiceOwnership } from './service-ownership-collection';
export { defineModule, ServiceRegistry } from './service-registry';
