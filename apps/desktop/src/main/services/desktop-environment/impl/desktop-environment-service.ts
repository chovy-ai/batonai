import { resolve } from 'node:path';
import { Disposable } from '@batonai/bedrock/dispose';
import { app } from 'electron';
import type { IDesktopEnvironmentService } from '../desktop-environment.interface';

export class DesktopEnvironmentService extends Disposable implements IDesktopEnvironmentService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;
  readonly daemonPath: string;
  readonly rendererRoot: string;
  readonly preloadPath: string;
  readonly logPath: string;
  readonly rendererUrl: string;
  readonly allowedOrigin: string;
  readonly development: boolean;
  readonly packaged: boolean;
  readonly appVersion: string;
  readonly tlsDir: string;

  constructor(entryDirectory: string) {
    super();
    this.packaged = app.isPackaged;
    const devUrl = this.packaged ? undefined : process.env.ELECTRON_RENDERER_URL;
    this.daemonPath = this.packaged
      ? resolve(process.resourcesPath, 'bin/daemon')
      : resolve(entryDirectory, '../../../../bin/daemon');
    this.rendererRoot = resolve(entryDirectory, '../renderer');
    this.preloadPath = resolve(entryDirectory, '../preload/index.cjs');
    this.logPath = resolve(app.getPath('logs'), 'daemon.log');
    this.rendererUrl = devUrl ?? 'app://batonai/index.html';
    this.allowedOrigin = devUrl ? new URL(devUrl).origin : 'app://batonai';
    this.development = Boolean(devUrl);
    this.appVersion = app.getVersion();
    this.tlsDir = resolve(app.getPath('userData'), this.packaged ? 'daemon-tls' : 'daemon-tls-dev');
  }
}
