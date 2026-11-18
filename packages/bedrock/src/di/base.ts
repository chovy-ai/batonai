/** A service participates in dependency injection explicitly. */
export type BrandedService = { readonly _serviceBrand: undefined };

/** An identity carries both its contract and its literal registration name. */
export interface ServiceIdentifier<T, Name extends string = string> {
  readonly type: T;
  readonly name: Name;
  toString(): string;
}
export interface ServicesAccessor {
  get<T>(id: ServiceIdentifier<T>): T;
}
export function createServiceId<T>() {
  return <const Name extends string>(name: Name): ServiceIdentifier<T, Name> =>
    Object.freeze({ name, toString: () => name }) as unknown as ServiceIdentifier<T, Name>;
}
export type AnyConstructor<T = unknown> = new (...args: never[]) => T;
export type Dependencies<C> = C extends {
  readonly deps: infer D extends readonly ServiceIdentifier<unknown>[];
}
  ? D
  : readonly [];
export type DependencyTypes<D extends readonly ServiceIdentifier<unknown>[]> = {
  -readonly [K in keyof D]: D[K] extends ServiceIdentifier<infer T> ? T : never;
};
export type StaticArguments<
  P extends unknown[],
  D extends readonly unknown[],
> = D extends readonly [unknown, ...infer Rest]
  ? P extends [...infer Head, unknown]
    ? StaticArguments<Head, Rest>
    : never
  : P;
export type ConstructorArguments<C extends AnyConstructor> = StaticArguments<
  ConstructorParameters<C>,
  Dependencies<C>
>;
export type ValidateConstructor<C extends AnyConstructor> = number extends Dependencies<C>['length']
  ? { readonly 依赖必须使用元组: 'Use static readonly deps = [...] as const' }
  : [
        ...ConstructorArguments<C>,
        ...DependencyTypes<Dependencies<C>>,
      ] extends ConstructorParameters<C>
    ? unknown
    : ConstructorParameters<C> extends [
          ...ConstructorArguments<C>,
          ...DependencyTypes<Dependencies<C>>,
        ]
      ? unknown
      : { readonly 依赖与构造函数不匹配: C };
export function getServiceDependencies(
  ctor: AnyConstructor,
): { id: ServiceIdentifier<unknown>; index: number }[] {
  return (('deps' in ctor ? ctor.deps : []) as readonly ServiceIdentifier<unknown>[]).map(
    (id, index) => ({ id, index }),
  );
}
