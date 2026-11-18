import type { IDisposable } from '../dispose';
import type { Event } from './emitter';

export type IMakeShortcutEvent<T> = (val: T) => Event<[T]>;

export function makeSyncShortcutEvent<T>(val: T) {
  return (callback: (val: T) => void): IDisposable => {
    callback(val);

    return {
      dispose() {
        // eslint-disable-next-line @typescript-eslint/no-empty-function
      },
    };
  };
}

export function makeAsyncShortcutEvent<T>(val: T) {
  return (callback: (val: T) => void): IDisposable => {
    const handle = setTimeout(() => {
      callback(val);
    }, 0);

    return {
      dispose() {
        clearTimeout(handle);
      },
    };
  };
}
