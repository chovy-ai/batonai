import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
export interface ILifecycleService extends BrandedService {
  acquire(): boolean;
  install(onDispose: () => void): void;
}
export const ILifecycleService = createServiceId<ILifecycleService>()('lifecycleService');
