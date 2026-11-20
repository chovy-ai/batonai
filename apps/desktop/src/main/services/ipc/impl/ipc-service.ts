import { Disposable } from '@batonai/bedrock/dispose';
import { ipcMain } from 'electron';
import { daemonEndpointChannel } from '../../../../ipc-channels';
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
    ipcMain.handle(daemonEndpointChannel, (event) => {
      const frame = event.senderFrame;
      if (
        !frame ||
        frame !== event.sender.mainFrame ||
        !isTrustedFrame(frame.url, this.environment.allowedOrigin)
      ) {
        throw new Error('Untrusted IPC request');
      }
      return this.daemon.getDaemonEndpoint();
    });
  }
  override dispose(): void {
    ipcMain.removeHandler(daemonEndpointChannel);
    super.dispose();
  }
}
