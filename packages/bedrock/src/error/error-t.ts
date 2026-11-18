import type { LvErrorOr, LvErrorRef, LvRealErrorRef } from './error-base';

//
// Error类
//
// 用户给函数签名明确错误
// function foo(): LvErrorRef
//   return makeOk();  // 如果没有错误
//   return makeError(code, msg);  // 指定错误码和携带消息
//
//   const SomeError = errorConst(code, msg);  // 更推荐用errorConst生成
//   return SomeError();
//

const errorRefSymbol = Symbol('errorRef');

function findJsError(error: LvErrorRef | Error) {
  let obj: LvErrorRef | Error | undefined = error;
  while (obj) {
    if (obj instanceof Error) {
      return obj;
    }
    obj = (obj as LvErrorRef).cause;
  }
  // 如果没有Error，那就序列化error
  return new Error((error as LvErrorRef).toString());
}

export function makeOk<K>(): LvErrorOr<never, K> {
  // A successful result without a payload has historically returned null.
  // Keep the void result assignable to success types that supply a payload.
  return makeOkWith<never, K>(null as never);
}

export function makeOkWith<T, K = unknown>(value: T): LvErrorOr<T, K> {
  return {
    ok: true,
    value,
    pair() {
      return [null, value];
    },
    code: 0,
    msg: '',
    ...{ [errorRefSymbol]: true }, // 跳过类型检测
  };
}

function printCause(cause: LvErrorRef | Error | undefined): string {
  if (cause === undefined) {
    return '';
  } else if (cause instanceof Error) {
    return `\ncaused by [jsError]${cause.name}-${cause.message}`;
  } else {
    return `\ncaused by [${cause.code}]${cause.msg}${cause.ok ? '' : printCause(cause.cause)}`;
  }
}

function internalMakeError<T>(
  code: number,
  msg: string,
  cause?: LvErrorRef | Error,
  errorInfo?: T,
) {
  const errorRef: LvRealErrorRef<T> = {
    ok: false,
    code,
    msg,
    cause,
    errorInfo,
    toString() {
      return `[${code}]${msg}.${cause ? printCause(cause) : ''}`;
    },
    pair() {
      return [errorRef, null];
    },
    stack: cause instanceof Error ? cause.stack : undefined,
    findJsError: () => findJsError(errorRef),
    ...{ [errorRefSymbol]: true }, // 跳过类型检测
  };
  return errorRef;
}

export function makeError<T = unknown>(
  code: number,
  msg: string,
  errorInfo?: T,
): LvRealErrorRef<T> {
  return internalMakeError(code, msg, undefined, errorInfo);
}

export function makeErrorBy<T = unknown>(
  code: number,
  msg: string,
  cause: LvErrorRef | Error,
  errorInfo?: T,
): LvRealErrorRef<T> {
  return internalMakeError(code, msg, cause, errorInfo);
}

export function isLvErrorRef(val: unknown): val is LvErrorRef {
  return typeof val === 'object' && val !== null && errorRefSymbol in val;
}
