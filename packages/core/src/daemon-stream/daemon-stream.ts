import { Emitter } from '@batonai/bedrock/event';
import { ClientFrameSchema, ServerFrameSchema } from '@batonai/proto/daemon/v1/stream';
import {
  create,
  fromBinary,
  fromJsonString,
  type MessageInitShape,
  toBinary,
  toJsonString,
} from '@bufbuild/protobuf';
import { IDaemonClient } from '../daemon-client/daemon-client.interface';
import { IDesktopBridge } from '../desktop-bridge/desktop-bridge.interface';
import type { DaemonEvent, DaemonStreamStatus, IDaemonStream } from './daemon-stream.interface';

const heartbeatTimeout = 30_000;

export class DaemonStream implements IDaemonStream {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IDesktopBridge, IDaemonClient] as const;
  private readonly statusChanged = new Emitter<[DaemonStreamStatus]>();
  readonly onStatus = this.statusChanged.event;
  private readonly refreshers = new Set<(signal: AbortSignal) => Promise<void>>();
  private readonly subscriptions = new Map<string, Set<(event: DaemonEvent) => void>>();
  private currentStatus: DaemonStreamStatus = 'connecting';
  private socket?: WebSocket;
  private attempt?: AbortController;
  private retry?: ReturnType<typeof setTimeout>;
  private heartbeat?: ReturnType<typeof setTimeout>;
  private failures = 0;
  private after = 0n;
  private active = false;
  private disposed = false;

  constructor(
    private readonly binary: boolean,
    private readonly bridge: IDesktopBridge,
    private readonly daemon: IDaemonClient,
  ) {}

  get status(): DaemonStreamStatus {
    return this.currentStatus;
  }

  start(): void {
    if (this.active || this.disposed) return;
    this.active = true;
    void this.connect();
  }

  subscribe(topic: string, receive: (event: DaemonEvent) => void) {
    const listener = (event: DaemonEvent) => receive(event);
    let listeners = this.subscriptions.get(topic);
    if (!listeners) {
      listeners = new Set();
      this.subscriptions.set(topic, listeners);
      this.send({ case: 'subscribe', value: { topics: [topic] } });
    }
    listeners.add(listener);
    return {
      dispose: () => {
        if (!listeners.delete(listener) || listeners.size > 0) return;
        this.subscriptions.delete(topic);
        this.send({ case: 'unsubscribe', value: { topics: [topic] } });
      },
    };
  }

  onResync(refresh: (signal: AbortSignal) => Promise<void>) {
    this.refreshers.add(refresh);
    return { dispose: () => this.refreshers.delete(refresh) };
  }

  private setStatus(status: DaemonStreamStatus): void {
    if (this.currentStatus === status) return;
    this.currentStatus = status;
    this.statusChanged.fire(status);
  }

  private async connect(): Promise<void> {
    const attempt = new AbortController();
    this.attempt = attempt;
    try {
      const config = await this.bridge.getDaemonConfig();
      const ticket = await this.daemon.issueStreamTicket(attempt.signal);
      if (attempt.signal.aborted) return;
      const url = new URL(config.wsUrl);
      url.searchParams.set('ticket', ticket);
      const protocol = this.binary ? 'batonai.v1.proto' : 'batonai.v1.json';
      const socket = new WebSocket(url, protocol);
      socket.binaryType = 'arraybuffer';
      this.socket = socket;
      this.armHeartbeat(socket);
      socket.onopen = () => {
        this.failures = 0;
        const topics = [...this.subscriptions.keys()];
        if (topics.length > 0) this.send({ case: 'subscribe', value: { topics } });
        this.resume();
        this.setStatus('connected');
      };
      socket.onmessage = ({ data }) => {
        if (socket !== this.socket) return;
        this.armHeartbeat(socket);
        void this.receive(socket, data, attempt.signal).catch(() => socket.close());
      };
      socket.onerror = () => socket.close();
      socket.onclose = () => this.reconnect(attempt);
    } catch {
      this.reconnect(attempt);
    }
  }

  private async receive(socket: WebSocket, data: unknown, signal: AbortSignal): Promise<void> {
    if (signal.aborted || socket !== this.socket) return;
    const frame =
      typeof data === 'string'
        ? fromJsonString(ServerFrameSchema, data)
        : fromBinary(ServerFrameSchema, new Uint8Array(data as ArrayBuffer));
    const { kind, seq } = frame;
    if (kind.case === 'resyncRequired') {
      await Promise.all([...this.refreshers].map((refresh) => refresh(signal)));
      if (signal.aborted || socket !== this.socket) return;
      this.after = seq;
      this.resume();
    }
    if (kind.case === 'event' && seq > this.after) {
      const { topic } = kind.value;
      for (const receive of this.subscriptions.get(topic) ?? []) receive({ topic, sequence: seq });
      this.after = seq;
      this.send({ case: 'ack', value: { seq } });
    }
  }

  private send(kind: MessageInitShape<typeof ClientFrameSchema>['kind']): void {
    const socket = this.socket;
    if (socket?.readyState !== WebSocket.OPEN) return;
    const frame = create(ClientFrameSchema, { kind });
    socket.send(
      this.binary
        ? Uint8Array.from(toBinary(ClientFrameSchema, frame))
        : toJsonString(ClientFrameSchema, frame),
    );
  }

  private resume(): void {
    this.send({ case: 'resume', value: { afterSeq: this.after } });
  }

  private armHeartbeat(socket: WebSocket): void {
    clearTimeout(this.heartbeat);
    this.heartbeat = setTimeout(() => socket.close(), heartbeatTimeout);
  }

  private reconnect(attempt: AbortController): void {
    if (this.attempt !== attempt || attempt.signal.aborted) return;
    attempt.abort();
    clearTimeout(this.heartbeat);
    this.socket = undefined;
    this.setStatus('disconnected');
    const delay = Math.min(
      500 * 2 ** Math.min(this.failures++, 5) * (1 + Math.random() * 0.2),
      10_000,
    );
    this.retry = setTimeout(() => void this.connect(), delay);
  }

  dispose(): void {
    this.disposed = true;
    this.attempt?.abort();
    clearTimeout(this.retry);
    clearTimeout(this.heartbeat);
    this.socket?.close();
    this.socket = undefined;
    this.subscriptions.clear();
    this.refreshers.clear();
    this.statusChanged.dispose();
  }
}
