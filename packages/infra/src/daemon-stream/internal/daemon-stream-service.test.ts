import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { ClientFrameSchema, ServerFrameSchema } from '@batonai/proto/daemon/v1/stream';
import { create, fromJsonString, type MessageInitShape, toJsonString } from '@bufbuild/protobuf';
import { afterEach, expect, it, vi } from 'vitest';
import { IDaemonEndpointService, IDaemonStreamService, IDaemonTransportService } from '../../index';
import { configureInfraServices } from '../../register';
import { SubscriptionManager } from './subscription-manager';

class Socket {
  static readonly OPEN = 1;
  static instances: Socket[] = [];
  readonly sent: string[] = [];
  readyState = 0;
  onopen?: () => void;
  onmessage?: (message: { data: string }) => void;
  onclose?: () => void;

  constructor(
    readonly url: URL,
    readonly protocol: string,
  ) {
    Socket.instances.push(this);
  }

  open() {
    this.readyState = Socket.OPEN;
    this.onopen?.();
  }

  send(frame: string) {
    this.sent.push(frame);
  }

  close() {
    this.readyState = 3;
    this.onclose?.();
  }

  receive(seq: bigint, kind: MessageInitShape<typeof ServerFrameSchema>['kind']) {
    const data = toJsonString(ServerFrameSchema, create(ServerFrameSchema, { seq, kind }), {
      useProtoFieldName: true,
    });
    this.onmessage?.({ data });
  }

  get frames() {
    return this.sent.map((frame) => fromJsonString(ClientFrameSchema, frame).kind);
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Socket.instances = [];
});

it('publishes connection state and resumes the stream after a replay gap', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', Socket);
  const base = configureInfraServices(false)(
    new ServiceRegistry().registerInstance(IDaemonEndpointService, {
      _serviceBrand: undefined,
      resolve: async () => ({
        baseUrl: 'https://127.0.0.1:1',
        wsUrl: 'wss://127.0.0.1:1/stream',
        token: 'test',
      }),
    }),
  );
  const container = new InstantiationService(base);
  const transport = getService(container, IDaemonTransportService);
  vi.spyOn(transport, 'issueStreamTicket').mockResolvedValue('ticket');
  const refresh = vi.fn(async (_signal: AbortSignal) => {});
  const statusChanged = vi.fn();
  try {
    const stream = getService(container, IDaemonStreamService);
    stream.onDidChangeStatus(statusChanged);
    stream.onResync(refresh);
    const first = vi.fn();
    const a = stream.subscribe('updates', first);
    const b = stream.subscribe('updates', vi.fn());

    stream.start();
    await vi.advanceTimersByTimeAsync(0);
    const socket = Socket.instances[0];
    if (!socket) {
      throw new Error('Expected an initial connection');
    }
    expect(socket.protocol).toBe('batonai.v1.json');
    expect(socket.url.searchParams.get('ticket')).toBe('ticket');
    socket.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(stream.status).toBe('connected');
    expect(statusChanged).toHaveBeenLastCalledWith('connected');
    expect(socket.frames).toMatchObject([
      { case: 'subscribe', value: { topics: ['updates'] } },
      { case: 'resume', value: { afterSeq: 0n } },
    ]);

    socket.receive(1n, { case: 'event', value: { topic: 'updates', payload: '{}' } });
    socket.receive(1n, { case: 'event', value: { topic: 'updates', payload: '{}' } });
    expect(first).toHaveBeenCalledExactlyOnceWith({ topic: 'updates', seq: 1n, payload: '{}' });
    socket.receive(0n, { case: 'subscribed', value: { topics: ['updates'] } });
    await expect(a.ready).resolves.toBe(true);
    await expect(b.ready).resolves.toBe(true);
    expect(socket.frames.at(-1)).toMatchObject({ case: 'ack', value: { seq: 1n } });
    a.dispose();
    expect(socket.frames.at(-1)?.case).toBe('ack');
    b.dispose();
    expect(socket.frames.at(-1)?.case).toBe('unsubscribe');

    socket.receive(7n, { case: 'resyncRequired', value: {} });
    await vi.advanceTimersByTimeAsync(0);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(socket.frames.at(-1)).toMatchObject({ case: 'resume', value: { afterSeq: 7n } });

    socket.close();
    expect(stream.status).toBe('disconnected');
    await vi.advanceTimersByTimeAsync(1000);
    const reconnected = Socket.instances[1];
    if (!reconnected) {
      throw new Error('Expected a reconnection');
    }
    reconnected.open();
    expect(reconnected.frames).toMatchObject([{ case: 'resume', value: { afterSeq: 7n } }]);
    expect(statusChanged.mock.calls.flat()).toEqual(['connected', 'disconnected', 'connected']);
  } finally {
    container.dispose();
  }
  expect(Socket.instances[1]?.readyState).toBe(3);
  expect(vi.getTimerCount()).toBe(0);
});

it('settles confirmation only for the active subscription and cancels released waiters', async () => {
  const subscriptions = new SubscriptionManager();
  try {
    const previous = subscriptions.subscribe('topic', vi.fn());
    subscriptions.sent(['topic']);
    previous.dispose();
    await expect(previous.ready).resolves.toBe(false);

    const active = subscriptions.subscribe('topic', vi.fn());
    subscriptions.sent(['topic']);
    const confirmed = vi.fn();
    void active.ready.then(confirmed);
    subscriptions.confirm(['topic']);
    await Promise.resolve();
    expect(confirmed).not.toHaveBeenCalled();

    subscriptions.disconnected();
    subscriptions.sent(['topic']);
    subscriptions.confirm(['topic']);
    await expect(active.ready).resolves.toBe(true);
    const existing = subscriptions.subscribe('topic', vi.fn());
    await expect(existing.ready).resolves.toBe(true);
    active.dispose();
    existing.dispose();
  } finally {
    subscriptions.dispose();
  }
});
