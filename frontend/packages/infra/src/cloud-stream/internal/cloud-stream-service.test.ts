import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ICloudTransportService } from '../../cloud-transport';
import { CloudStreamService } from './cloud-stream-service';

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  readonly listeners = new Map<string, Set<(event: unknown) => void>>();
  closed = false;

  constructor(readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  addEventListener(type: string, listener: (event: unknown) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  emit(type: string, event: unknown = {}): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.emit('close');
  }
}

function makeTransport(serverUrl: string, authToken: string): ICloudTransportService {
  return {
    _serviceBrand: undefined,
    configured: serverUrl !== '',
    authenticated: authToken !== '',
    serverUrl,
    authToken,
    request: vi.fn(),
    put: vi.fn(),
  };
}

describe('CloudStreamService', () => {
  afterEach(() => {
    FakeWebSocket.instances = [];
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('connects to /v1/stream with token and delivers parsed frames', () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const service = new CloudStreamService(makeTransport('http://101.33.221.22', 'tok-123'));
    const frames: unknown[] = [];
    service.subscribe((msg) => frames.push(msg));

    service.start();
    expect(service.status).toBe('connecting');
    expect(FakeWebSocket.instances).toHaveLength(1);
    expect(FakeWebSocket.instances[0]?.url).toBe('ws://101.33.221.22/v1/stream?token=tok-123');

    FakeWebSocket.instances[0]?.emit('open');
    expect(service.status).toBe('connected');

    const wire = { conversationId: 'conversation_id' } as const;
    const hintPayload = { type: 'hint', hint: { [wire.conversationId]: 'c1', seq: 5 } };
    FakeWebSocket.instances[0]?.emit('message', {
      data: JSON.stringify(hintPayload),
    });
    expect(frames).toEqual([hintPayload]);

    service.dispose();
    expect(service.status).toBe('disconnected');
  });

  it('stays disconnected without auth token', () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const service = new CloudStreamService(makeTransport('http://101.33.221.22', ''));
    service.start();
    expect(FakeWebSocket.instances).toHaveLength(0);
    expect(service.status).toBe('disconnected');
    service.dispose();
  });

  it('reconnects after close and fires onReconnect', () => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const service = new CloudStreamService(makeTransport('https://api.example.com', 'tok'));
    const reconnects = vi.fn();
    service.onReconnect(reconnects);

    service.start();
    FakeWebSocket.instances[0]?.emit('open');
    expect(reconnects).not.toHaveBeenCalled();

    FakeWebSocket.instances[0]?.close();
    expect(service.status).toBe('disconnected');

    vi.advanceTimersByTime(1_000);
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(FakeWebSocket.instances[1]?.url).toBe('wss://api.example.com/v1/stream?token=tok');
    FakeWebSocket.instances[1]?.emit('open');
    expect(reconnects).toHaveBeenCalledTimes(1);

    service.dispose();
  });
});
