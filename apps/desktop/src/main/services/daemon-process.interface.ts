import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { DaemonConfig } from '@batonai/core';
export interface IDaemonProcessService extends BrandedService {
  start(): Promise<void>;
  getConfig(): DaemonConfig;
  stop(): Promise<void>;
  onUnexpectedExit(listener: (error: Error) => void): IDisposable;
  dispose(): void;
}
export const IDaemonProcessService =
  createServiceId<IDaemonProcessService>()('daemonProcessService');
