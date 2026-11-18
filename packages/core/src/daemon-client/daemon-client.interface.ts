import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Process metadata adapted from the RPC response to frontend values. */
export interface DaemonInfo {
  readonly version: string;
  readonly pid: number;
  readonly startedAt: Date;
}
/** Calls the local daemon directly; failures propagate to the caller. */
export interface IDaemonClient extends BrandedService {
  getInfo(signal?: AbortSignal): Promise<DaemonInfo>;
}
export const IDaemonClient = createServiceId<IDaemonClient>()('daemonClient');
