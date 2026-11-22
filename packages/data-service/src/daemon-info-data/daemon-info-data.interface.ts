import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface DaemonInfo {
  readonly version: string;
  readonly hostname: string;
  readonly pid: number;
  readonly startedAt: Date;
}

export class DaemonInfoDataError extends Error {
  constructor(
    readonly kind: 'invalid-response',
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/** Fetches daemon process metadata with optional cancellation. Invalid payloads reject with DaemonInfoDataError. Request failures propagate as DaemonRequestError. */
export interface IDaemonInfoDataService extends BrandedService {
  getInfo(signal?: AbortSignal): Promise<DaemonInfo>;
}

export const IDaemonInfoDataService =
  createServiceId<IDaemonInfoDataService>()('daemonInfoDataService');
