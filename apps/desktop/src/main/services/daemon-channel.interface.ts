import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

/** Owns the main process's authenticated WebSocket and native-result replies. */
export interface IDaemonChannelService extends BrandedService {
  /** Starts in the background after daemon readiness; connection failure is retried. */
  start(): void;
  dispose(): void;
}
export const IDaemonChannelService =
  createServiceId<IDaemonChannelService>()('daemonChannelService');
