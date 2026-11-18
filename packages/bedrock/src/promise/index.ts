// defer相关
// 包装后可dispose的promise能力
export type { CancelablePromise, Deferred } from './promise';
// 并发执行一组promise
// 让一个promise设置超时时间
// 生成一个等待AbortSignal的promise
export {
  defer,
  makeCancelablePromise,
  makePromiseWithTimeout,
  parallelPromise,
  waitForAbortSignal,
} from './promise';
