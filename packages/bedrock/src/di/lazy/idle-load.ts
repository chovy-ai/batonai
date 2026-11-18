import { schedulerCallback } from '../../scheduler';
import type { BrandedService } from '../base';
import { SyncDescriptor } from '../descriptor';
import { IInstantiationService } from '../instantiation-service.interface';
import type { ILazyServiceLoader, LazyServiceLoader } from './lazy-service';

class IdleServiceLoader<T extends BrandedService> implements ILazyServiceLoader<T> {
  public readonly _serviceBrand: undefined;

  protected _service: ILazyServiceLoader<T>;

  static readonly deps = [IInstantiationService] as const;
  constructor(
    originService: new (...args: any[]) => LazyServiceLoader<T>,
    staticArguments: any[],
    protected readonly _instantiationService: IInstantiationService,
  ) {
    this._service = this._instantiationService.createInstance(originService, ...staticArguments);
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
  ctor: new (..._args: any[]) => ILazyServiceLoader<T>,
  staticArguments: any[] = [],
): SyncDescriptor<new (...args: any[]) => ILazyServiceLoader<T>, any> {
  return new SyncDescriptor<new (...args: any[]) => ILazyServiceLoader<T>, any>(IdleServiceLoader, [
    ctor,
    staticArguments,
  ]);
}
