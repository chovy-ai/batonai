import { schedulerCallback } from '../../scheduler';
import type { AnyConstructor, BrandedService } from '../base';
import { SyncDescriptor } from '../descriptor';
import { IInstantiationService } from '../instantiation-service.interface';
import type { ILazyServiceLoader, LazyServiceLoader } from './lazy-service';

class IdleServiceLoader<T extends BrandedService> implements ILazyServiceLoader<T> {
  public readonly _serviceBrand: undefined;

  protected _service: ILazyServiceLoader<T>;

  static readonly deps = [IInstantiationService] as const;
  constructor(
    originService: AnyConstructor<LazyServiceLoader<T>>,
    staticArguments: unknown[],
    protected readonly _instantiationService: IInstantiationService,
  ) {
    this._service = this._instantiationService.createInstance(
      originService as new (
        ...args: unknown[]
      ) => LazyServiceLoader<T>,
      ...staticArguments,
    );
    schedulerCallback(() => this._service.preload());
  }

  get loaded() {
    return this._service.loaded;
  }

  getInstance() {
    return this._service.getInstance();
  }

  preload() {
    this._service.preload();
  }
}

export function makeLazyServiceIdleLoad<T extends BrandedService>(
  ctor: AnyConstructor<LazyServiceLoader<T>>,
  staticArguments: unknown[] = [],
): SyncDescriptor<typeof IdleServiceLoader<T>, [typeof ctor, unknown[]]> {
  return new SyncDescriptor(IdleServiceLoader<T>, [ctor, staticArguments]);
}
