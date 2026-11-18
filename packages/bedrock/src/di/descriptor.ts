import type { AnyConstructor, ConstructorArguments } from './base';

type Prefix<P extends any[], S extends any[]> = S extends [unknown, ...infer Tail]
  ? P extends [infer Head, ...infer Rest]
    ? [Head, ...Prefix<Rest, Tail>]
    : never
  : [];
type Drop<P extends any[], S extends any[]> = S extends [unknown, ...infer Tail]
  ? P extends [unknown, ...infer Rest]
    ? Drop<Rest, Tail>
    : never
  : P;
export type RemainingArguments<C extends AnyConstructor, S extends any[]> = Drop<
  ConstructorArguments<C>,
  S
>;
/** Typed constructor, static prefix arguments and delayed-instantiation policy. */
export class SyncDescriptor<C extends AnyConstructor, const S extends any[] = []> {
  constructor(
    readonly ctor: C,
    readonly staticArguments: S &
      (S extends Prefix<ConstructorArguments<C>, S>
        ? unknown
        : { readonly 静态参数不匹配: S }) = [] as any,
    readonly supportsDelayedInstantiation = false,
  ) {}
}
export interface SyncDescriptor0<T> {
  readonly ctor: new () => T;
}
