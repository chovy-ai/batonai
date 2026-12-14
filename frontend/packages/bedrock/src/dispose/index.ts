// dispose核心接口

// 记录持有关系的核心数据结构
export { DisposableStore } from './disposable-store';
// dispose常用类型
// 可以作为IDisposable的基类，自带disposableStore
// 容器类，允许替换内部的IDisposable，每次替换时，旧value自动dispose
// 容器类，内部IDisposable对象最多只执行一次dispose
// 容器类，表示一个IDisposable的转移
export { Disposable, MutableDisposable, SafeDisposable, TransferDisposable } from './disposable-t';
// 辅助函数，判断是否是disposable对象
// 开发阶段辅助函数，忽略disposable泄漏检测
export {
  ignoreDispose,
  isDisposable,
  makeSafeDisposable,
  makeTransferDisposable,
} from './disposable-utils';
export type { IDisposable } from './dispose-base';
// 辅助常量，空的IDisposable对象
export { EmptyDispose } from './dispose-base';
// 辅助函数，定时器disposable化
export { setDisposableInterval, setDisposableTimeout } from './timer';
export { disableTrack, enableTrack, SET_PARENT_OF_DISPOSABLE } from './tracker';
