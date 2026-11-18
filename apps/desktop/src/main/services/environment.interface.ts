import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
export interface IDesktopEnvironment extends BrandedService {
  readonly daemonPath: string;
  readonly rendererRoot: string;
  readonly preloadPath: string;
  readonly logPath: string;
  readonly rendererUrl: string;
  readonly allowedOrigin: string;
  readonly development: boolean;
}
export const IDesktopEnvironment = createServiceId<IDesktopEnvironment>()('desktopEnvironment');
