import { useInsertionEffect, useRef, useState } from 'react';

function notMountedYet(): never {
  throw new Error('usePersistCallback: the callback cannot be called before the component mounts.');
}

/**
 * 返回一个引用永远不变的函数，调用时执行最近一次提交的渲染里传入的 `fn`。
 *
 * 用途：把回调传给 `memo` / `observer` 子组件时保持 props 稳定，又不用维护依赖数组。
 * 参考 ahooks `useMemoizedFn` 和 React `useEffectEvent` RFC 的 polyfill。
 *
 * - 输入输出：签名与 `fn` 相同；返回值和异常原样透传。
 * - 时机：`fn` 在 insertion effect 里更新，早于所有 layout effect 和 effect，
 *   所以子组件的 `useLayoutEffect` 里调用也能拿到最新的 `fn`；不在渲染过程中写 ref，
 *   未提交的渲染不会污染它。
 * - 错误：只能在事件处理和 effect 里调用。组件挂载前调用会抛错；
 *   挂载后在渲染过程中调用拿到的是上一次提交的 `fn`，不要这样用。
 */
export function usePersistCallback<A extends unknown[], R>(
  fn: (...args: A) => R,
): (...args: A) => R {
  const latest = useRef<(...args: A) => R>(notMountedYet);
  useInsertionEffect(() => {
    latest.current = fn;
  });
  const [persisted] = useState(
    () =>
      (...args: A): R =>
        latest.current(...args),
  );
  return persisted;
}
