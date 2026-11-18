import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Process metadata adapted from the RPC response to frontend values. */
export interface DaemonInfo {
  readonly version: string;
  readonly pid: number;
  readonly startedAt: Date;
}
/** Calls the local daemon directly; failures propagate to the caller. */
export interface IDaemonClientService extends BrandedService {
  getInfo(signal?: AbortSignal): Promise<DaemonInfo>;
  /** Obtains a fresh, single-use WebSocket credential. */
  issueStreamTicket(signal?: AbortSignal): Promise<string>;
}
export const IDaemonClientService = createServiceId<IDaemonClientService>()('daemonClientService');
