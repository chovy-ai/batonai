import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { Event } from '@batonai/bedrock/event';

export type DaemonStreamStatus = 'connecting' | 'connected' | 'disconnected';
export interface DaemonEvent {
  readonly topic: string;
  readonly sequence: bigint;
}

/** Owns one renderer WebSocket, replay position, and reconnection timer. */
export interface IDaemonStreamService extends BrandedService {
  readonly status: DaemonStreamStatus;
  readonly onDidChangeStatus: Event<[DaemonStreamStatus]>;
  /** Establishes the connection in the background. Repeated calls are safe. */
  start(): void;
  /** Registers an asynchronous state refresh before resuming after a replay gap. */
  onResync(refresh: (signal: AbortSignal) => Promise<void>): IDisposable;
  /** Receives events for a topic until disposed. Listeners should complete synchronously. */
  subscribe(topic: string, receive: (event: DaemonEvent) => void): IDisposable;
  dispose(): void;
}
export const IDaemonStreamService = createServiceId<IDaemonStreamService>()('daemonStreamService');
