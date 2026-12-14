import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { app, type Event } from 'electron';
import { IDaemonProcessService } from '../../daemon-process/contract/daemon-process.interface';
import { IWindowService } from '../../window/contract/window.interface';
import type { ILifecycleService } from '../contract/lifecycle.interface';
export class LifecycleService extends Disposable implements ILifecycleService {
  static readonly deps = [IDaemonProcessService, IWindowService] as const;
  declare readonly _serviceBrand: undefined;
  private quitting = false;
  get isQuitting(): boolean {
    return this.quitting;
  }
  constructor(
    private readonly daemon: IDaemonProcessService,
    private readonly window: IWindowService,
  ) {
    super();
  }
  acquire(): boolean {
    return app.requestSingleInstanceLock();
  }
  install(onDispose: () => void): void {
    const focus = () => this.window.focus();
    const keepOpen = () => {};
    const beforeQuit = (event: Event) => {
      if (this.quitting) {
        return;
      }
      event.preventDefault();
      this.quitting = true;
      this.window.destroy();
      void this.daemon.stop().finally(() => {
        onDispose();
        app.quit();
      });
    };
    app.on('second-instance', focus);
    app.on('activate', focus);
    app.on('window-all-closed', keepOpen);
    app.on('before-quit', beforeQuit);
    this._register(
      makeSafeDisposable(() => {
        app.off('second-instance', focus);
        app.off('activate', focus);
        app.off('window-all-closed', keepOpen);
        app.off('before-quit', beforeQuit);
      }),
    );
  }
}
