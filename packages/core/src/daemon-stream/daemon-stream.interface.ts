import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';

export type DaemonStreamStatus = 'connecting' | 'connected' | 'disconnected';
export interface DaemonEvent {
  readonly topic: string;
  readonly sequence: bigint;
}

export interface IDaemonStreamModel {
  readonly status: DaemonStreamStatus;
  readonly connected: boolean;
}

/** Owns one renderer WebSocket, replay position, and reconnection timer. */
export interface IDaemonStreamService extends BrandedService {
  readonly model: IDaemonStreamModel;
  /** Establishes the connection in the background. Repeated calls are safe. */
  start(): void;
  /** Registers an asynchronous state refresh before resuming after a replay gap. */
  onResync(refresh: (signal: AbortSignal) => Promise<void>): IDisposable;
  /** Receives events for a topic until disposed. Listeners should complete synchronously. */
  subscribe(topic: string, receive: (event: DaemonEvent) => void): IDisposable;
  dispose(): void;
}
export const IDaemonStreamService = createServiceId<IDaemonStreamService>()('daemonStreamService');
