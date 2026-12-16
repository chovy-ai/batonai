import { execFileSync } from 'node:child_process';
import { hostname } from 'node:os';
import { Disposable } from '@batonai/bedrock/dispose';
import {
  BrowserWindow,
  dialog,
  type IpcMainInvokeEvent,
  ipcMain,
  nativeTheme,
  shell,
} from 'electron';
import {
  chooseDirectoryChannel,
  chooseWorkspaceResourceChannel,
  daemonEndpointChannel,
  openDirectoryInEditorChannel,
  webPreviewChannel,
  windowFullscreenStateChannel,
  windowSetThemeChannel,
} from '../../../../ipc-channels';
import { IDaemonProcessService } from '../../daemon-process';
import { IDesktopEnvironmentService } from '../../desktop-environment';
import { IWebPreviewService } from '../../web-preview';
import type { IIpcService } from '../contract/ipc.interface';

import { directoryEditorUrl } from './directory-editor-url';
import { isTrustedFrame } from './trusted-frame';

export class IpcService extends Disposable implements IIpcService {
  static readonly deps = [
    IDesktopEnvironmentService,
    IDaemonProcessService,
    IWebPreviewService,
  ] as const;
  declare readonly _serviceBrand: undefined;
  private cachedHostLabel?: string | null;
  constructor(
    private readonly environment: IDesktopEnvironmentService,
    private readonly daemon: IDaemonProcessService,
    private readonly preview: IWebPreviewService,
  ) {
    super();
  }
  register(): void {
    ipcMain.handle(daemonEndpointChannel, (event) => {
      this.assertTrusted(event);
      const endpoint = this.daemon.getDaemonEndpoint();
      const hostLabel = this.resolveHostLabel();
      return hostLabel ? { ...endpoint, hostname: hostLabel } : endpoint;
    });
    ipcMain.handle(webPreviewChannel, (event, command: unknown) => {
      this.assertTrusted(event);
      return this.preview.update(event.sender, command);
    });
    ipcMain.handle(openDirectoryInEditorChannel, async (event, path: unknown) => {
      this.assertTrusted(event);
      await shell.openExternal(await directoryEditorUrl(path));
    });
    ipcMain.handle(chooseDirectoryChannel, async (event) => {
      this.assertTrusted(event);
      return this.choosePath(event, 'openDirectory');
    });
    ipcMain.handle(chooseWorkspaceResourceChannel, (event, kind: unknown) => {
      this.assertTrusted(event);
      if (kind !== 'file' && kind !== 'directory') {
        throw new Error('Invalid workspace preview selection');
      }
      return this.choosePath(event, kind === 'file' ? 'openFile' : 'openDirectory');
    });
    ipcMain.handle(windowFullscreenStateChannel, (event) => {
      this.assertTrusted(event);
      return BrowserWindow.fromWebContents(event.sender)?.isFullScreen() ?? false;
    });
    ipcMain.handle(windowSetThemeChannel, (event, mode: unknown) => {
      this.assertTrusted(event);
      if (mode !== 'system' && mode !== 'light' && mode !== 'dark') {
        throw new Error('Invalid theme mode');
      }
      nativeTheme.themeSource = mode;
    });
  }

  private async choosePath(event: IpcMainInvokeEvent, kind: 'openFile' | 'openDirectory') {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const options = { properties: [kind] } satisfies Electron.OpenDialogOptions;
    const selection = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    return selection.canceled ? undefined : selection.filePaths[0];
  }

  private resolveHostLabel(): string | undefined {
    if (this.cachedHostLabel !== undefined) {
      return this.cachedHostLabel ?? undefined;
    }
    if (process.platform === 'darwin') {
      try {
        const name = execFileSync('scutil', ['--get', 'ComputerName'], {
          encoding: 'utf8',
          timeout: 500,
        }).trim();
        if (name) {
          this.cachedHostLabel = name;
          return name;
        }
      } catch {
        // Fall back to os.hostname below.
      }
    }
    const fallback =
      hostname()
        .replace(/\.local$/i, '')
        .trim() || null;
    this.cachedHostLabel = fallback;
    return fallback ?? undefined;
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
    ipcMain.removeHandler(openDirectoryInEditorChannel);
    ipcMain.removeHandler(chooseWorkspaceResourceChannel);
    ipcMain.removeHandler(webPreviewChannel);
    ipcMain.removeHandler(windowFullscreenStateChannel);
    ipcMain.removeHandler(windowSetThemeChannel);
    super.dispose();
  }
}
