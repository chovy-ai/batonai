import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Computes read-only runtime paths and origin policy from Electron and the entry directory. */
export interface IDesktopEnvironmentService extends BrandedService {
  readonly daemonPath: string;
  readonly rendererRoot: string;
  readonly preloadPath: string;
  readonly logPath: string;
  readonly rendererUrl: string;
  readonly allowedOrigin: string;
  readonly development: boolean;
  readonly packaged: boolean;
  readonly appVersion: string;
  readonly tlsDir: string;
}
export const IDesktopEnvironmentService = createServiceId<IDesktopEnvironmentService>()(
  'desktopEnvironmentService',
);
