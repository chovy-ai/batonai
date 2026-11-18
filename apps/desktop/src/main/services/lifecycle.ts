import { app } from 'electron';
import { IDaemonProcessService } from './daemon-process.interface';
import type { ILifecycleService } from './lifecycle.interface';
import { IWindowService } from './window.interface';
export class LifecycleService implements ILifecycleService {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IDaemonProcessService, IWindowService] as const;
  private quitting = false;
  get isQuitting(): boolean {
    return this.quitting;
  }
  constructor(
    private readonly daemon: IDaemonProcessService,
    private readonly window: IWindowService,
  ) {}
  acquire(): boolean {
    return app.requestSingleInstanceLock();
  }
  install(onDispose: () => void): void {
    app.on('second-instance', () => this.window.focus());
    app.on('activate', () => this.window.focus());
    app.on('window-all-closed', () => {});
    app.on('before-quit', (event) => {
      if (this.quitting) return;
      event.preventDefault();
      this.quitting = true;
      this.window.destroy();
      void this.daemon.stop().finally(() => {
        onDispose();
        app.quit();
      });
    });
  }
}
