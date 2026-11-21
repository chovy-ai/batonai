import { Disposable } from '@batonai/bedrock/dispose';
import { BrowserWindow, dialog, type IpcMainInvokeEvent, ipcMain } from 'electron';
import { chooseDirectoryChannel, daemonEndpointChannel } from '../../../../ipc-channels';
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
      this.assertTrusted(event);
      return this.daemon.getDaemonEndpoint();
    });
    ipcMain.handle(chooseDirectoryChannel, async (event) => {
      this.assertTrusted(event);
      const parent = BrowserWindow.fromWebContents(event.sender);
      const options = { properties: ['openDirectory'] } satisfies Electron.OpenDialogOptions;
      const selection = parent
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options);
      return selection.canceled ? undefined : selection.filePaths[0];
    });
  }

  private assertTrusted(event: IpcMainInvokeEvent): void {
    const frame = event.senderFrame;
    if (
      !frame ||
      frame !== event.sender.mainFrame ||
      !isTrustedFrame(frame.url, this.environment.allowedOrigin)
    ) {
      throw new Error('Untrusted IPC request');
    }
  }

  override dispose(): void {
    ipcMain.removeHandler(daemonEndpointChannel);
    ipcMain.removeHandler(chooseDirectoryChannel);
    super.dispose();
  }
}
