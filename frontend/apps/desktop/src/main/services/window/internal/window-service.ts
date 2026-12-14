import { Disposable } from '@batonai/bedrock/dispose';
import { BrowserWindow, nativeTheme, shell } from 'electron';
import { windowFullscreenChangedChannel } from '../../../../ipc-channels';
import { IDesktopEnvironmentService } from '../../desktop-environment/contract/desktop-environment.interface';
import type { IWindowService } from '../contract/window.interface';

const DARK_WINDOW_BACKGROUND = '#000000';
const LIGHT_WINDOW_BACKGROUND = '#ffffff';

function resolveWindowBackgroundColor(): string {
  return nativeTheme.shouldUseDarkColors ? DARK_WINDOW_BACKGROUND : LIGHT_WINDOW_BACKGROUND;
}

export class WindowService extends Disposable implements IWindowService {
  static readonly deps = [IDesktopEnvironmentService] as const;
  declare readonly _serviceBrand: undefined;
  private window?: BrowserWindow;
  private loaded = false;
  private pendingDestination?: string;
  private quitting = false;
  private readonly syncWindowTheme = () => {
    if (this.window && !this.window.isDestroyed()) {
      this.window.setBackgroundColor(resolveWindowBackgroundColor());
    }
  };
  constructor(private readonly environment: IDesktopEnvironmentService) {
    super();
  }
  async create(): Promise<void> {
    const isMac = process.platform === 'darwin';
    const window = new BrowserWindow({
      width: 1280,
      height: 820,
      minWidth: 960,
      minHeight: 640,
      backgroundColor: resolveWindowBackgroundColor(),
      titleBarStyle: isMac ? 'hiddenInset' : 'default',
      ...(isMac ? { trafficLightPosition: { x: 14, y: 13 } } : {}),
      show: false,
      title: 'BatonAI',
      webPreferences: {
        preload: this.environment.preloadPath,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
      },
    });
    this.window = window;
    nativeTheme.on('updated', this.syncWindowTheme);
    window.once('closed', () => {
      nativeTheme.off('updated', this.syncWindowTheme);
    });
    window.on('enter-full-screen', () => {
      if (!window.isDestroyed()) {
        window.webContents.send(windowFullscreenChangedChannel, true);
      }
    });
    window.on('leave-full-screen', () => {
      if (!window.isDestroyed()) {
        window.webContents.send(windowFullscreenChangedChannel, false);
      }
    });
    window.on('close', (event) => {
      if (this.quitting) {
        return;
      }
      event.preventDefault();
      window.hide();
    });
    window.webContents.on('will-navigate', (event) => {
      event.preventDefault();
    });
    window.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//.test(url)) {
        void shell.openExternal(url);
      }
      return { action: 'deny' };
    });
    await window.loadURL(this.environment.rendererUrl);
    this.loaded = true;
    window.show();
    if (this.pendingDestination) {
      this.openDestination(this.pendingDestination);
      this.pendingDestination = undefined;
    }
  }
  focus(): void {
    if (this.window?.isMinimized()) {
      this.window.restore();
    }
    this.window?.show();
    this.window?.focus();
  }
  openDestination(destination: string): void {
    if (!this.loaded || !this.window) {
      this.pendingDestination = destination;
      return;
    }
    this.focus();
    this.window.webContents.send('native:navigate', destination);
  }
  destroy(): void {
    this.quitting = true;
    nativeTheme.off('updated', this.syncWindowTheme);
    this.window?.destroy();
    this.window = undefined;
    this.loaded = false;
  }
}
