import { makeSafeDisposable } from '../dispose';

export function invokeNextLoop(fn: (...args: unknown[]) => void) {
  const handle = setTimeout(() => {
    fn();
  }, 0);
  return makeSafeDisposable(() => clearTimeout(handle));
}
