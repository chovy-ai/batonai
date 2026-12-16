import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { WebPreviewCommand } from '@batonai/infra/host-web-preview';
/** Ephemeral daemon credentials, scoped to one running desktop application. */
export interface DaemonEndpoint {
  readonly baseUrl: string;
  readonly wsUrl: string;
  readonly token: string;
  readonly hostname?: string;
}

/** Function-only API exposed from the isolated preload context. */
export interface DesktopBridgeApi {
  chooseDirectory(): Promise<string | undefined>;
  chooseWorkspaceResource(kind: 'file' | 'directory'): Promise<string | undefined>;
  updateWebPreview(command: WebPreviewCommand): Promise<void>;
  /** Opens an existing local directory in Cursor. Invalid paths and launch failures reject. */
  openDirectoryInEditor(path: string): Promise<void>;
  getPathForFile(file: File): string | undefined;
  getDaemonEndpoint(): Promise<DaemonEndpoint>;
  /** Receives a destination from a clicked native notification. Returns an unsubscribe function. */
  onNativeNavigation(listener: (destination: string) => void): () => void;
  /** Returns the current OS platform string (e.g. 'darwin', 'win32', 'linux'). */
  getPlatform?(): string;
  /** Queries whether the host desktop window is currently fullscreen. */
  getWindowFullscreenState?(): Promise<boolean>;
  /** Subscribes to desktop window fullscreen transitions. Returns an unsubscribe function. */
  onWindowFullscreenStateChange?(listener: (fullscreen: boolean) => void): () => void;
  /** Syncs the desktop native window appearance with the renderer theme mode. */
  setTheme?(mode: 'system' | 'light' | 'dark'): Promise<void>;
}
/** Invokes allowlisted preload operations. IPC failures propagate to the caller. */
export interface IDesktopBridgeService extends BrandedService, DesktopBridgeApi {}
export const IDesktopBridgeService =
  createServiceId<IDesktopBridgeService>()('desktopBridgeService');
