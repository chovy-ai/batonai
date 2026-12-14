import { Disposable } from '@batonai/bedrock/dispose';
import type { WebPreviewCommand } from '@batonai/infra/host-web-preview';
import type { DesktopBridgeApi, IDesktopBridgeService } from '../contract/desktop-bridge.interface';

export class DesktopBridgeService extends Disposable implements IDesktopBridgeService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly api: DesktopBridgeApi) {
    super();
  }

  chooseDirectory() {
    return this.api.chooseDirectory();
  }

  chooseWorkspaceResource(kind: 'file' | 'directory') {
    return this.api.chooseWorkspaceResource(kind);
  }

  updateWebPreview(command: WebPreviewCommand) {
    return this.api.updateWebPreview(command);
  }

  openDirectoryInEditor(path: string): Promise<void> {
    return this.api.openDirectoryInEditor(path);
  }

  getPathForFile(file: File) {
    return this.api.getPathForFile(file);
  }

  getDaemonEndpoint() {
    return this.api.getDaemonEndpoint();
  }

  onNativeNavigation(listener: (destination: string) => void) {
    return this.api.onNativeNavigation(listener);
  }

  getPlatform(): string {
    return this.api.getPlatform?.() ?? 'unknown';
  }

  getWindowFullscreenState(): Promise<boolean> {
    return this.api.getWindowFullscreenState?.() ?? Promise.resolve(false);
  }

  onWindowFullscreenStateChange(listener: (fullscreen: boolean) => void): () => void {
    return this.api.onWindowFullscreenStateChange?.(listener) ?? (() => {});
  }

  setTheme(mode: 'system' | 'light' | 'dark'): Promise<void> {
    return this.api.setTheme?.(mode) ?? Promise.resolve();
  }
}
