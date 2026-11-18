import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Ephemeral daemon credentials, scoped to one running desktop application. */
export interface DaemonConfig {
  readonly baseUrl: string;
  readonly wsUrl: string;
  readonly token: string;
}
/** Function-only API exposed from the isolated preload context. */
export interface DesktopBridgeApi {
  getDaemonConfig(): Promise<DaemonConfig>;
  /** Receives a destination from a clicked native notification. Returns an unsubscribe function. */
  onNativeNavigation(listener: (destination: string) => void): () => void;
}
/** Invokes allowlisted preload operations. IPC failures propagate to the caller. */
export interface IDesktopBridgeService extends BrandedService, DesktopBridgeApi {}
export const IDesktopBridgeService =
  createServiceId<IDesktopBridgeService>()('desktopBridgeService');
