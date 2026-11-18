import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Serves renderer assets from the app://batonai origin without escaping their root. */
export interface IProtocolService extends BrandedService {
  /** Declares scheme privileges before Electron becomes ready. */
  registerScheme(): void;
  /** Installs the asset handler after Electron becomes ready. */
  install(): void;
}
export const IProtocolService = createServiceId<IProtocolService>()('protocolService');
