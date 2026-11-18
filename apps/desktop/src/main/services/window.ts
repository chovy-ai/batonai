import { BrowserWindow, shell } from 'electron';
import { IDesktopEnvironment } from './environment.interface';
import type { IWindowService } from './window.interface';

export class WindowService implements IWindowService {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IDesktopEnvironment] as const;
  private window?: BrowserWindow;
  constructor(private readonly environment: IDesktopEnvironment) {}
  async create(): Promise<void> {
    const window = new BrowserWindow({
      width: 960,
      height: 680,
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
    window.webContents.on('will-navigate', (event) => {
      event.preventDefault();
    });
    window.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
    await window.loadURL(this.environment.rendererUrl);
    window.show();
  }
  focus(): void {
    if (this.window?.isMinimized()) this.window.restore();
    this.window?.focus();
  }
}
