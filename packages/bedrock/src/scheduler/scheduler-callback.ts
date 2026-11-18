import type { IDisposable } from '../dispose';
import { CallbackToken } from './callback-token';
import { getScheduler } from './core/scheduler';
import { makeTask } from './core/utils';
import type { IOptions, IScheduledCallback, PriorityLevel } from './type';

export interface ICallbackToken extends IDisposable {
  /**
   * 更新优先级
   */
  updatePriorityLevel: (priorityLevel: PriorityLevel) => void;
}

export function schedulerCallback(
  callback: IScheduledCallback,
  options: IOptions = {},
): ICallbackToken {
  const newTask = makeTask(callback, options);
  getScheduler().addTask(newTask);

  return new CallbackToken(newTask);
}
