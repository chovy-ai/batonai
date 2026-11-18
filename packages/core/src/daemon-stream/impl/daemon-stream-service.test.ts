import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { ClientFrameSchema, ServerFrameSchema } from '@batonai/proto/daemon/v1/stream';
import { create, fromJsonString, type MessageInitShape, toJsonString } from '@bufbuild/protobuf';
import { isObservableProp } from 'mobx';
import { afterEach, expect, it, vi } from 'vitest';
import { IDaemonClientService } from '../../daemon-client';
import { IDaemonInfoService } from '../../daemon-info';
import { IDesktopBridgeService } from '../../desktop-bridge';
import { configureCoreServices } from '../../register';
import { expectAnemicModel } from '../../test-support/model-assertions';
import { IDaemonStreamService } from '../daemon-stream.interface';
import { DaemonStreamModel } from './daemon-stream-model';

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
    const data = toJsonString(ServerFrameSchema, create(ServerFrameSchema, { seq, kind }));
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

it('tracks connection state, topics, replay and metadata for the renderer', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', Socket);
  const base = configureCoreServices(false)(
    new ServiceRegistry().registerInstance(IDesktopBridgeService, {
      _serviceBrand: undefined,
      getDaemonConfig: async () => ({
        baseUrl: 'https://127.0.0.1:1',
        wsUrl: 'wss://127.0.0.1:1/stream',
        token: 'test',
      }),
      onNativeNavigation: () => () => {},
    }),
  );
  const container = new InstantiationService(base);
  const daemon = getService(container, IDaemonClientService);
  const getInfo = vi.spyOn(daemon, 'getInfo').mockResolvedValue({
    version: 'test',
    pid: 42,
    startedAt: new Date(0),
  });
  vi.spyOn(daemon, 'issueStreamTicket').mockResolvedValue('ticket');
  try {
    const stream = getService(container, IDaemonStreamService);
    const info = getService(container, IDaemonInfoService);
    expectAnemicModel(stream.model);
    expectAnemicModel(info.model);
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
    expect(stream.model.connected).toBe(true);
    expect(info.model.info?.pid).toBe(42);
    expect(socket.frames).toMatchObject([
      { case: 'subscribe', value: { topics: ['updates'] } },
      { case: 'resume', value: { afterSeq: 0n } },
    ]);

    socket.receive(1n, { case: 'event', value: { topic: 'updates' } });
    socket.receive(1n, { case: 'event', value: { topic: 'updates' } });
    expect(first).toHaveBeenCalledExactlyOnceWith({ topic: 'updates', sequence: 1n });
    expect(socket.frames.at(-1)).toMatchObject({ case: 'ack', value: { seq: 1n } });
    a.dispose();
    expect(socket.frames.at(-1)?.case).toBe('ack');
    b.dispose();
    expect(socket.frames.at(-1)?.case).toBe('unsubscribe');

    socket.receive(7n, { case: 'resyncRequired', value: {} });
    await vi.advanceTimersByTimeAsync(0);
    expect(getInfo).toHaveBeenCalledTimes(2);
    expect(socket.frames.at(-1)).toMatchObject({ case: 'resume', value: { afterSeq: 7n } });

    socket.close();
    expect(stream.model.status).toBe('disconnected');
    await vi.advanceTimersByTimeAsync(1000);
    const reconnected = Socket.instances[1];
    if (!reconnected) {
      throw new Error('Expected a reconnection');
    }
    reconnected.open();
    expect(reconnected.frames).toMatchObject([{ case: 'resume', value: { afterSeq: 7n } }]);
    expect(getInfo).toHaveBeenCalledTimes(3);
  } finally {
    container.dispose();
  }
  expect(getInfo.mock.lastCall?.[0]?.aborted).toBe(true);
  expect(Socket.instances[1]?.readyState).toBe(3);
  expect(vi.getTimerCount()).toBe(0);
});

it('declares connection status as observable', () => {
  expect(isObservableProp(new DaemonStreamModel(), 'status')).toBe(true);
});
