import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Ephemeral daemon credentials, scoped to one running desktop application. */
export interface DaemonConfig {
  readonly baseUrl: string;
  readonly token: string;
}
/** The only renderer-to-main bridge; never exposes raw Electron IPC. */
export interface IDesktopBridge extends BrandedService {
  getDaemonConfig(): Promise<DaemonConfig>;
}
export const IDesktopBridge = createServiceId<IDesktopBridge>()('desktopBridge');
