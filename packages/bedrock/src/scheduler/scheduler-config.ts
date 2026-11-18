import { getScheduler } from './core/scheduler';
import type { IConfig } from './type';

export function schedulerConfig(config: IConfig) {
  if (config.fps !== undefined) {
    getScheduler().executor.setFrameRate(config.fps);
  }

  if (config.enableInputPending !== undefined) {
    getScheduler().setEnableInputPending(config.enableInputPending);
  }
}

export function schedulerResetConfig() {
  getScheduler().executor.resetFrameRate();
  getScheduler().setEnableInputPending(true);
}
