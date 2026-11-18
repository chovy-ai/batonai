import type {
  AnyConstructor,
  BrandedService,
  ConstructorArguments,
  Dependencies,
  ServiceIdentifier,
  ValidateConstructor,
} from './base';
import { SyncDescriptor } from './descriptor';
import { ServiceCollection } from './service-collection';
import { ServiceOwnership, ServiceOwnershipCollection } from './service-ownership-collection';

export enum InstantiationType {
  Eager = 0,
  Delayed = 1,
}
type Missing<Have extends string, C extends AnyConstructor> = Exclude<
  Dependencies<C>[number]['name'],
  Have
>;
type Ready<Have extends string, C extends AnyConstructor> = ValidateConstructor<C> &
  ([Missing<Have, C>] extends [never] ? unknown : { readonly 缺少依赖: Missing<Have, C> });
type Fresh<Own extends string, Name extends string> = Name extends Own
  ? { readonly 重复注册: Name }
  : unknown;

/** Register in dependency order; retain each call's returned type. */
export class ServiceRegistry<Have extends string = 'instantiation', Own extends string = never> {
  declare readonly availableServices: Have;
  protected readonly _registry: [
    ServiceIdentifier<any>,
    SyncDescriptor<any, any> | BrandedService,
  ][] = [];
  protected readonly _serviceOwnership = new ServiceOwnershipCollection();
  private readonly _ids = new Set<string>();
  constructor(_config: { checkDuplicate?: boolean } = {}) {}
  get registry() {
    return this._registry;
  }
  register<T extends BrandedService, const Name extends string, C extends AnyConstructor>(
    id: ServiceIdentifier<T, Name> & Fresh<Own, Name>,
    ctor: C &
      (new (
        ...args: any[]
      ) => NoInfer<T>) &
      Ready<Have, C> &
      (ConstructorArguments<C> extends []
        ? unknown
        : { readonly 需要静态参数: ConstructorArguments<C> }),
    delayed?: boolean | InstantiationType,
  ): ServiceRegistry<Have | Name, Own | Name>;
  register<
    T extends BrandedService,
    const Name extends string,
    C extends AnyConstructor,
    S extends any[],
  >(
    id: ServiceIdentifier<T, Name> & Fresh<Own, Name>,
    descriptor: SyncDescriptor<C, S> &
      (S extends ConstructorArguments<C> ? unknown : { readonly 静态参数不完整: S }) &
      Ready<Have, C> &
      (InstanceType<C> extends NoInfer<T> ? unknown : { readonly 实现与服务不匹配: T }),
  ): ServiceRegistry<Have | Name, Own | Name>;
  register(
    id: ServiceIdentifier<any>,
    value: AnyConstructor | SyncDescriptor<any, any>,
    delayed = false,
  ): any {
    this.add(
      id,
      value instanceof SyncDescriptor
        ? value
        : new SyncDescriptor(value, [] as any, Boolean(delayed)),
    );
    return this;
  }
  registerWithArgs<T extends BrandedService, const Name extends string, C extends AnyConstructor>(
    id: ServiceIdentifier<T, Name> & Fresh<Own, Name>,
    ctor: C & (new (...args: any[]) => NoInfer<T>) & Ready<Have, C>,
    args: ConstructorArguments<C>,
    delayed = false,
  ): ServiceRegistry<Have | Name, Own | Name> {
    this.add(id, new SyncDescriptor(ctor, args as any, delayed));
    return this as ServiceRegistry<Have | Name, Own | Name>;
  }
  registerInstance<T extends BrandedService, const Name extends string>(
    id: ServiceIdentifier<T, Name> & Fresh<Own, Name>,
    instance: NoInfer<T>,
    options?: { ownership: ServiceOwnership },
  ): ServiceRegistry<Have | Name, Own | Name> {
    this.add(id, instance);
    this._serviceOwnership.set(id, options?.ownership ?? ServiceOwnership.Owned);
    return this as ServiceRegistry<Have | Name, Own | Name>;
  }
  private add(id: ServiceIdentifier<any>, value: SyncDescriptor<any, any> | BrandedService) {
    if (this._ids.has(id.name)) throw new Error(`service: ${id} duplicate register.`);
    this._ids.add(id.name);
    this._registry.push([id, value]);
  }
  makeCollection(): ServiceCollection {
    return new ServiceCollection({ entries: this.registry, ownership: this._serviceOwnership });
  }
}
/** Preserve the exact registry returned by a reusable module registration function. */
export function defineModule<Required extends string, Provided extends string, O extends string>(
  register: (registry: ServiceRegistry<Required>) => ServiceRegistry<Provided, O>,
) {
  return <Have extends string, Own extends string>(
    registry: ServiceRegistry<Have, Own> &
      ([Extract<O, Own>] extends [never] ? unknown : { readonly 重复注册模块: Extract<O, Own> }) &
      ([Exclude<Required, Have>] extends [never]
        ? unknown
        : { readonly 缺少模块依赖: Exclude<Required, Have> }),
  ): ServiceRegistry<Have | Provided, Own | O> =>
    register(registry as unknown as ServiceRegistry<Required>) as unknown as ServiceRegistry<
      Have | Provided,
      Own | O
    >;
}
