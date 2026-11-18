import { ipcMain } from 'electron';
import { IDaemonProcessService } from './daemon-process.interface';
import { IDesktopEnvironment } from './environment.interface';
import type { IIpcService } from './ipc.interface';

export function isTrustedFrame(address: string, origin: string): boolean {
  try {
    const url = new URL(address);
    const expected = new URL(origin);
    return (
      url.protocol === expected.protocol &&
      url.host === expected.host &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
export class IpcService implements IIpcService {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IDesktopEnvironment, IDaemonProcessService] as const;
  constructor(
    private readonly environment: IDesktopEnvironment,
    private readonly daemon: IDaemonProcessService,
  ) {}
  register(): void {
    ipcMain.handle('daemon:get-config', (event) => {
      const frame = event.senderFrame;
      if (
        !frame ||
        frame !== event.sender.mainFrame ||
        !isTrustedFrame(frame.url, this.environment.allowedOrigin)
      )
        throw new Error('Untrusted IPC request');
      return this.daemon.getConfig();
    });
  }
  dispose(): void {
    ipcMain.removeHandler('daemon:get-config');
  }
}
