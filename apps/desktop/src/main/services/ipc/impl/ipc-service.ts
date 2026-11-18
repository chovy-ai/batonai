import { Disposable } from '@batonai/bedrock/dispose';
import { ipcMain } from 'electron';
import { IDaemonProcessService } from '../../daemon-process/daemon-process.interface';
import { IDesktopEnvironmentService } from '../../desktop-environment/desktop-environment.interface';
import type { IIpcService } from '../ipc.interface';

import { isTrustedFrame } from './trusted-frame';

export class IpcService extends Disposable implements IIpcService {
  static readonly deps = [IDesktopEnvironmentService, IDaemonProcessService] as const;
  declare readonly _serviceBrand: undefined;
  constructor(
    private readonly environment: IDesktopEnvironmentService,
    private readonly daemon: IDaemonProcessService,
  ) {
    super();
  }
  register(): void {
    ipcMain.handle('daemon:get-config', (event) => {
      const frame = event.senderFrame;
      if (
        !frame ||
        frame !== event.sender.mainFrame ||
        !isTrustedFrame(frame.url, this.environment.allowedOrigin)
      ) {
        throw new Error('Untrusted IPC request');
      }
      return this.daemon.getConfig();
    });
  }
  override dispose(): void {
    ipcMain.removeHandler('daemon:get-config');
    super.dispose();
  }
}
