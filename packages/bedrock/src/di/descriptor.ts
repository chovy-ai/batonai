import type { AnyConstructor, ConstructorArguments } from './base';

/** Typed constructor, static prefix arguments and delayed-instantiation policy. */
export class SyncDescriptor<C extends AnyConstructor, S extends any[] = ConstructorArguments<C>> {
  constructor(
    readonly ctor: C,
    readonly staticArguments: S = [] as unknown as S,
    readonly supportsDelayedInstantiation = false,
  ) {}
}
export interface SyncDescriptor0<T> {
  readonly ctor: new () => T;
}
