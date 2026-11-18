import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Coordinates the single-instance lock, application events and orderly child shutdown. */
export interface ILifecycleService extends BrandedService {
  readonly isQuitting: boolean;
  /** Acquires the single-instance lock; false means this process must quit. */
  acquire(): boolean;
  /** Hooks app events and invokes onDispose after daemon shutdown, before the final quit. */
  install(onDispose: () => void): void;
}
export const ILifecycleService = createServiceId<ILifecycleService>()('lifecycleService');
