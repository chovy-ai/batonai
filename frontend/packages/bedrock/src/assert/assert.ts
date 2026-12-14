function abort(reason: string): never {
  throw new Error(`assert(${reason})`);
}

/**
 * 断言表达式为真
 * @param expr
 * @param reason
 */
export function assert(expr: unknown, reason?: string): asserts expr {
  if (!expr) {
    abort(reason ?? '#expr is false');
  }
}

/**
 * 断言deadcode路径
 * @param reason
 */
export function assertNotHere(reason?: string): never {
  abort(reason ?? 'unreachable code flow');
}

/**
 * 断言类型不可达
 * @param member
 * @param message
 */
export function assertNever(member: never, message = 'Illegal value:'): never {
  abort(`${message}: ${member}`);
}

/**
 * 断言变量为null或者undefined
 * @param val
 * @param reason
 */
export function assertNotNil<T>(val: T, reason?: string): asserts val is NonNullable<T> {
  if (val === null || val === undefined) {
    abort(reason ?? '#val is nil');
  }
}

/** Returns a value and fails immediately when the caller's presence invariant is broken. */
export function requireNonNil<T>(value: T, reason?: string): NonNullable<T> {
  assertNotNil(value, reason);
  return value;
}
