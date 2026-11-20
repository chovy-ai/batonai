import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Owns the daemon:get-endpoint handler; only a trusted top-level frame can read credentials. */
export interface IIpcService extends BrandedService {
  /** Installs the handler once; call only after daemon readiness. */
  register(): void;
  /** Removes the handler during app shutdown. */
  dispose(): void;
}
export const IIpcService = createServiceId<IIpcService>()('ipcService');
