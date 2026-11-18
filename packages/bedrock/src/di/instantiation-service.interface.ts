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

export type GetLeadingNonServiceArgs<TArgs extends unknown[]> = TArgs extends []
  ? []
  : TArgs extends [...infer TFirst, BrandedService]
    ? GetLeadingNonServiceArgs<TFirst>
    : TArgs;

export type RegistrySource<Have extends string = string> = Pick<
  ServiceRegistry<Have>,
  'availableServices' | 'makeCollection'
>;
export type ChildServices = RegistrySource | ServiceCollection;
export type RegisteredServices<Source> = Source extends RegistrySource<infer Have> ? Have : never;

interface InstantiationOperations {
  readonly _serviceBrand: undefined;

  /**
   * Synchronously creates an instance that is denoted by the descriptor
   */
  createInstance: {
    <C extends new (...args: never[]) => unknown, S extends unknown[]>(
      descriptor: SyncDescriptor<C, S>,
      ...args: RemainingArguments<C, S>
    ): InstanceType<C>;
    <T>(descriptor: SyncDescriptor0<T>): T;
    <Ctor extends new (...args: never[]) => unknown, R extends InstanceType<Ctor>>(
      ctor: Ctor & ValidateConstructor<Ctor>,
      ...args: ConstructorArguments<Ctor>
    ): R;
  };

  /**
   * Calls a function with a service accessor.
   */
  invokeFunction: <R, TS extends unknown[] = []>(
    fn: (accessor: ServicesAccessor, ...args: TS) => R,
    ...args: TS
  ) => R;

  /** Disposes services owned by this container. */
  dispose: () => void;
}

interface RuntimeInstantiationService extends InstantiationOperations {
  childRegistry(): RegistrySource;
  createChild<Source extends ChildServices>(services: Source): RuntimeInstantiationService;
}

/** A container with a statically known set of registered services. */
export interface TypedInstantiationService<Have extends string> extends InstantiationOperations {
  childRegistry(): ServiceRegistry<Have>;
  createChild<Source extends ChildServices>(
    services: Source,
  ): TypedInstantiationService<Have | RegisteredServices<Source>>;
}

export type IInstantiationService<Have extends string | undefined = undefined> = [Have] extends [
  string,
]
  ? TypedInstantiationService<Extract<Have, string>>
  : RuntimeInstantiationService;

export const IInstantiationService = createServiceId<IInstantiationService>()('instantiation');
