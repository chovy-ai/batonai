import type {
  BrandedService,
  ConstructorArguments,
  ServicesAccessor,
  ValidateConstructor,
} from './base';
import { createServiceId } from './base';
import type { RemainingArguments, SyncDescriptor, SyncDescriptor0 } from './descriptor';
import type { ServiceCollection } from './service-collection';
import type { ServiceRegistry } from './service-registry';

export type GetLeadingNonServiceArgs<TArgs extends any[]> = TArgs extends []
  ? []
  : TArgs extends [...infer TFirst, BrandedService]
    ? GetLeadingNonServiceArgs<TFirst>
    : TArgs;

export interface IInstantiationService<Have extends string = any> {
  readonly _serviceBrand: undefined;

  /**
   * Synchronously creates an instance that is denoted by the descriptor
   */
  createInstance: {
    <C extends new (...args: any[]) => any, S extends any[]>(
      descriptor: SyncDescriptor<C, S>,
      ...args: RemainingArguments<C, S>
    ): InstanceType<C>;
    <T>(descriptor: SyncDescriptor0<T>): T;
    <Ctor extends new (...args: any[]) => any, R extends InstanceType<Ctor>>(
      ctor: Ctor & ValidateConstructor<Ctor>,
      ...args: ConstructorArguments<Ctor>
    ): R;
  };

  /**
   * Calls a function with a service accessor.
   */
  invokeFunction: <R, TS extends any[] = []>(
    fn: (accessor: ServicesAccessor, ...args: TS) => R,
    ...args: TS
  ) => R;

  /**
   * Creates a child of this service which inherits all current services
   * and adds/overwrites the given services.
   */
  childRegistry(): ServiceRegistry<Have>;
  createChild<Child extends string>(
    services: ServiceRegistry<Child, any>,
  ): IInstantiationService<Have | Child>;
  createChild(services: ServiceCollection): IInstantiationService<Have>;

  /**
   * 生命周期归属该DI上下文的服务进行销毁
   */
  dispose: () => void;
}

export const IInstantiationService = createServiceId<IInstantiationService>()('instantiation');
