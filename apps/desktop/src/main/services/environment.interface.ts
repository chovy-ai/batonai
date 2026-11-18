import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Read-only paths and origin policy assembled by the main entry point. Contains no secret. */
export interface IDesktopEnvironment extends BrandedService {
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
export const IDesktopEnvironment = createServiceId<IDesktopEnvironment>()('desktopEnvironment');
