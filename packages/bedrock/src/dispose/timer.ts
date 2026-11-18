import { makeSafeDisposable } from './disposable-utils';
import type { IDisposable } from './dispose-base';

export function setDisposableTimeout(
  fn: (...args: unknown[]) => void,
  timeout: number,
): IDisposable {
  const handle = setTimeout(() => {
    fn();
  }, timeout);
  return makeSafeDisposable(() => clearTimeout(handle));
}

export function setDisposableInterval(
  fn: (...args: unknown[]) => void,
  timeout: number,
): IDisposable {
  const handle = setInterval(() => {
    fn();
  }, timeout);
  return makeSafeDisposable(() => clearInterval(handle));
}
