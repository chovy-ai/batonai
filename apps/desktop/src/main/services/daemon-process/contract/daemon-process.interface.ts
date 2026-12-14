import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { DaemonEndpoint } from '../../../../renderer/desktop-bridge/contract/desktop-bridge.interface';
import type { DaemonCertificate } from '../../certificate/contract/certificate.interface';
/** Owns the daemon child process and ephemeral credentials for one app instance. */
export interface IDaemonProcessService extends BrandedService {
  /** Spawns the child and waits up to 30 seconds for readiness; rejects and cleans up on failure. */
  start(): Promise<void>;
  /** Returns a copy of current credentials; throws before readiness or after child exit. */
  getDaemonEndpoint(): DaemonEndpoint;
  /** Returns the public identity for the ready daemon, scoped to the main process. */
  getCertificate(): DaemonCertificate;
  /** Closes stdin, sends SIGTERM, then forces termination after 10 seconds. */
  stop(): Promise<void>;
  /** Subscribes to an unexpected child exit; disposing the subscription removes the listener. */
  onUnexpectedExit(listener: (error: Error) => void): IDisposable;
  dispose(): void;
}
export const IDaemonProcessService =
  createServiceId<IDaemonProcessService>()('daemonProcessService');
