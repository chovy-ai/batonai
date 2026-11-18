import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface DaemonInfo {
  readonly version: string;
  readonly pid: number;
  readonly startedAt: Date;
}

export class DaemonInfoDataError extends Error {
  constructor(
    readonly kind: 'request-failed' | 'invalid-response',
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/** Fetches daemon process metadata with optional cancellation. Request and response failures reject with DaemonInfoDataError. */
export interface IDaemonInfoDataService extends BrandedService {
  getInfo(signal?: AbortSignal): Promise<DaemonInfo>;
}

export const IDaemonInfoDataService =
  createServiceId<IDaemonInfoDataService>()('daemonInfoDataService');
