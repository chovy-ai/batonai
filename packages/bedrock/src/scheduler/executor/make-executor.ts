import type { IExecutor } from './executor.interface';
import { IdleCallbackExecutor } from './idle-callback-executor';
import { PostMessageExecutor } from './post-message-executor';

declare const global: {
  window?: unknown;
};

export function makeExecutor(): IExecutor {
  try {
    if (global.window) {
      return new PostMessageExecutor();
    }
  } catch (_e) {
    // ...
  }
  return new IdleCallbackExecutor();
}
