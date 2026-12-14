import type { AnyConstructor, ConstructorArguments } from './base';

type Prefix<P extends unknown[], S extends unknown[]> = S extends [unknown, ...infer Tail]
  ? P extends [infer Head, ...infer Rest]
    ? [Head, ...Prefix<Rest, Tail>]
    : never
  : [];
type Drop<P extends unknown[], S extends unknown[]> = S extends [unknown, ...infer Tail]
  ? P extends [unknown, ...infer Rest]
    ? Drop<Rest, Tail>
    : never
  : P;
export type RemainingArguments<C extends AnyConstructor, S extends unknown[]> = Drop<
  ConstructorArguments<C>,
  S
>;
type ValidatedStaticArguments<C extends AnyConstructor, S extends unknown[]> = S &
  (S extends Prefix<ConstructorArguments<C>, S> ? unknown : { readonly 静态参数不匹配: S });

/** Typed constructor, static prefix arguments and delayed-instantiation policy. */
export class SyncDescriptor<C extends AnyConstructor, const S extends unknown[] = []> {
  readonly staticArguments: S;

  constructor(
    readonly ctor: C,
    staticArguments: ValidatedStaticArguments<C, S> = [] as never,
    readonly supportsDelayedInstantiation = false,
  ) {
    this.staticArguments = staticArguments;
  }
}

export type ServiceDescriptor<T = unknown> = SyncDescriptor<AnyConstructor<T>, unknown[]>;

export function isServiceDescriptor<T>(
  value: T | ServiceDescriptor<T> | undefined,
): value is ServiceDescriptor<T> {
  return value instanceof SyncDescriptor;
}

export function describeService<C extends AnyConstructor>(
  ctor: C,
  args: ConstructorArguments<C>,
  delayed: boolean,
): ServiceDescriptor<InstanceType<C>> {
  // Registration checked the full static tuple. The descriptor accepts any valid prefix.
  return new SyncDescriptor(ctor as AnyConstructor<InstanceType<C>>, args as never, delayed);
}

export interface SyncDescriptor0<T> {
  readonly ctor: new () => T;
}
