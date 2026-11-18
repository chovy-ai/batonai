import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { DaemonInfo } from '../daemon-client/daemon-client.interface';

export interface IDaemonInfoModel {
  readonly info: DaemonInfo | undefined;
  readonly error: string | undefined;
}

/** Refreshes daemon metadata on connection and replay gaps; cancels pending work on disposal. */
export interface IDaemonInfoService extends BrandedService {
  readonly model: IDaemonInfoModel;
}
export const IDaemonInfoService = createServiceId<IDaemonInfoService>()('daemonInfoService');
