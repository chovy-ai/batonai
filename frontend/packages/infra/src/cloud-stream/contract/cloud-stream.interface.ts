import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { Event } from '@batonai/bedrock/event';

export type CloudStreamStatus = 'connecting' | 'connected' | 'disconnected';

/**
 * Owns one renderer WebSocket to the cloud server's `/v1/stream` endpoint with automatic
 * reconnection. Emits parsed JSON frames to subscribers without interpreting business payloads;
 * stays idle when the cloud transport has no server URL or auth token.
 */
export interface ICloudStreamService extends BrandedService {
  readonly status: CloudStreamStatus;
  readonly onDidChangeStatus: Event<[CloudStreamStatus]>;
  /** Starts the background connection loop. Repeated calls are safe. */
  start(): void;
  /** Subscribes to decoded JSON push frames until disposed. */
  subscribe(receive: (message: unknown) => void): IDisposable;
  /** Runs when the WebSocket reconnects after a drop so callers can catch up missed events. */
  onReconnect(listener: () => void): IDisposable;
  dispose(): void;
}

export const ICloudStreamService = createServiceId<ICloudStreamService>()('cloudStreamService');
