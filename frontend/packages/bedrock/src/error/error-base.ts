//
// 通用项目中使用的错误类型
//

export type LvErrorRef<K = unknown> = LvErrorOr<never, K>;

export interface LvRealErrorRef<K = unknown> {
  readonly ok: false;
  readonly code: number;
  readonly msg: string;
  readonly cause?: LvErrorRef | Error;
  readonly toString: () => string;
  readonly pair: () => [LvRealErrorRef<K>, null];
  readonly errorInfo?: K;

  /**
   * @deprecated 使用findJsError获取到jsError后再拿stack
   */
  readonly stack?: string;

  /**
   * 尽可能找到error对应的js错误
   */
  readonly findJsError: () => Error;
}

//
// 没有错误时
//
type LvValueRef<T> = {
  readonly ok: true;
  readonly code: 0;
  readonly msg: '';
  readonly cause?: undefined;
  readonly value: T;
  readonly toString: () => string;
  readonly pair: () => [null, T];
};

//
// 通用项目中使用的携带值可能错误类型
//
export type LvErrorOr<T, K = unknown> = (LvRealErrorRef<K> | LvValueRef<T>) & {
  readonly pair: () => [null, T] | [LvRealErrorRef<K>, null];
};
