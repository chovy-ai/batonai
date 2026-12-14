import { Disposable } from '@batonai/bedrock/dispose';
import { ClientFrameSchema, ServerFrameSchema } from '@batonai/proto/daemon/v1/stream';
import {
  create,
  fromBinary,
  fromJsonString,
  type MessageInitShape,
  toBinary,
  toJsonString,
} from '@bufbuild/protobuf';
import { IDaemonEndpointService } from '../../daemon-endpoint/contract/daemon-endpoint.interface';
import { IDaemonTransportService } from '../../daemon-transport/contract/daemon-transport.interface';
import type { DaemonStreamStatus } from '../contract/daemon-stream.interface';
import type { SubscriptionManager } from './subscription-manager';

const heartbeatTimeout = 30_000;

export class ConnectionManager extends Disposable {
  static readonly deps = [IDaemonEndpointService, IDaemonTransportService] as const;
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
    private readonly setStatus: (status: DaemonStreamStatus) => void,
    private readonly subscriptions: SubscriptionManager,
    private readonly endpoint: IDaemonEndpointService,
    private readonly transport: IDaemonTransportService,
  ) {
    super();
    this._register(
      subscriptions.onTopicChanged((topic, subscribed) => {
        this.send({ case: subscribed ? 'subscribe' : 'unsubscribe', value: { topics: [topic] } });
      }),
    );
  }

  start(): void {
    if (this.active || this.disposed) {
      return;
    }
    this.active = true;
    void this.connect();
  }

  private async connect(): Promise<void> {
    const attempt = new AbortController();
    this.attempt = attempt;
    try {
      const config = await this.endpoint.resolve();
      const ticket = await this.transport.issueStreamTicket(attempt.signal);
      if (attempt.signal.aborted) {
        return;
      }
      const url = new URL(config.wsUrl);
      url.searchParams.set('ticket', ticket);
      const protocol = this.binary ? 'batonai.v1.proto' : 'batonai.v1.json';
      const socket = new WebSocket(url, protocol);
      socket.binaryType = 'arraybuffer';
      this.socket = socket;
      this.armHeartbeat(socket);
      socket.onopen = () => {
        this.failures = 0;
        const topics = this.subscriptions.topics();
        if (topics.length > 0) {
          this.send({ case: 'subscribe', value: { topics } });
        }
        this.resume();
        this.setStatus('connected');
      };
      socket.onmessage = ({ data }) => {
        if (socket !== this.socket) {
          return;
        }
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
    if (signal.aborted || socket !== this.socket) {
      return;
    }
    const frame =
      typeof data === 'string'
        ? fromJsonString(ServerFrameSchema, data)
        : fromBinary(ServerFrameSchema, new Uint8Array(data as ArrayBuffer));
    const { kind, seq } = frame;
    if (kind.case === 'resyncRequired') {
      await this.subscriptions.resync(signal);
      if (signal.aborted || socket !== this.socket) {
        return;
      }
      this.after = seq;
      this.resume();
    }
    if (kind.case === 'subscribed') {
      this.subscriptions.confirm(kind.value.topics);
    }
    if (kind.case === 'event' && seq > this.after) {
      const { topic, payload } = kind.value;
      this.subscriptions.deliver({ topic, seq, payload });
      this.after = seq;
      this.send({ case: 'ack', value: { seq } });
    }
  }

  private send(kind: MessageInitShape<typeof ClientFrameSchema>['kind']): void {
    const socket = this.socket;
    if (socket?.readyState !== WebSocket.OPEN) {
      return;
    }
    if (kind?.case === 'subscribe') {
      this.subscriptions.sent(kind.value.topics ?? []);
    }
    const frame = create(ClientFrameSchema, { kind });
    socket.send(
      this.binary
        ? Uint8Array.from(toBinary(ClientFrameSchema, frame))
        : toJsonString(ClientFrameSchema, frame, { useProtoFieldName: true }),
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
    if (this.attempt !== attempt || attempt.signal.aborted) {
      return;
    }
    attempt.abort();
    clearTimeout(this.heartbeat);
    this.socket = undefined;
    this.subscriptions.disconnected();
    this.setStatus('disconnected');
    const delay = Math.min(
      500 * 2 ** Math.min(this.failures++, 5) * (1 + Math.random() * 0.2),
      10_000,
    );
    this.retry = setTimeout(() => void this.connect(), delay);
  }

  override dispose(): void {
    this.disposed = true;
    this.attempt?.abort();
    clearTimeout(this.retry);
    clearTimeout(this.heartbeat);
    this.socket?.close();
    this.socket = undefined;
    super.dispose();
  }
}
