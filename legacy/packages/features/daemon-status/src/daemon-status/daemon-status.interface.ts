import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { DaemonInfo } from '@batonai/data-service';
import type { DaemonStreamStatus } from '@batonai/infra';

export interface IDaemonStatusModel {
  readonly status: DaemonStreamStatus;
  readonly info: DaemonInfo | undefined;
  readonly error: { readonly message: string; readonly diagnostic?: string } | undefined;
}

/** Tracks daemon connectivity and refreshes metadata after connection and replay gaps. */
export interface IDaemonStatusService extends BrandedService {
  readonly model: IDaemonStatusModel;
  /** Starts observing the stream once. Pending refreshes are cancelled on disposal. */
  start(): void;
}

export const IDaemonStatusService = createServiceId<IDaemonStatusService>()('daemonStatusService');
