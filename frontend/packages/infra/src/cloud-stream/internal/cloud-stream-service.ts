import { Disposable, type IDisposable } from '@batonai/bedrock/dispose';
import { Emitter, type Event } from '@batonai/bedrock/event';
import { ICloudTransportService } from '../../cloud-transport';
import type { CloudStreamStatus, ICloudStreamService } from '../contract/cloud-stream.interface';

const INITIAL_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 15_000;

export class CloudStreamService extends Disposable implements ICloudStreamService {
  static readonly deps = [ICloudTransportService] as const;
  declare readonly _serviceBrand: undefined;

  private readonly statusEmitter = this._register(new Emitter<[CloudStreamStatus]>());
  readonly onDidChangeStatus: Event<[CloudStreamStatus]> = this.statusEmitter.event;
  private readonly listeners = new Set<(message: unknown) => void>();
  private readonly reconnectListeners = new Set<() => void>();

  private currentStatus: CloudStreamStatus = 'disconnected';
  private socket?: WebSocket;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private started = false;
  private disposed = false;
  private hasConnectedOnce = false;
  private backoffMs = INITIAL_BACKOFF_MS;

  constructor(private readonly transport: ICloudTransportService) {
    super();
  }

  get status(): CloudStreamStatus {
    return this.currentStatus;
  }

  start(): void {
    if (this.started || this.disposed) {
      return;
    }
    if (!this.transport.configured || !this.transport.authenticated) {
      return;
    }
    this.started = true;
    this.connect();
  }

  subscribe(receive: (message: unknown) => void): IDisposable {
    this.listeners.add(receive);
    return {
      dispose: () => {
        this.listeners.delete(receive);
      },
    };
  }

  onReconnect(listener: () => void): IDisposable {
    this.reconnectListeners.add(listener);
    return {
      dispose: () => {
        this.reconnectListeners.delete(listener);
      },
    };
  }

  override dispose(): void {
    this.disposed = true;
    this.clearReconnectTimer();
    this.closeSocket();
    this.listeners.clear();
    this.reconnectListeners.clear();
    this.setStatus('disconnected');
    super.dispose();
  }

  private connect(): void {
    if (this.disposed || !this.started) {
      return;
    }
    const url = toWebSocketUrl(this.transport.serverUrl, this.transport.authToken);
    if (!url || typeof WebSocket === 'undefined') {
      return;
    }
    this.setStatus('connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = ws;

    ws.addEventListener('open', () => {
      if (this.socket !== ws || this.disposed) {
        ws.close();
        return;
      }
      const isReconnect = this.hasConnectedOnce;
      this.hasConnectedOnce = true;
      this.backoffMs = INITIAL_BACKOFF_MS;
      this.setStatus('connected');
      if (isReconnect) {
        for (const listener of this.reconnectListeners) {
          listener();
        }
      }
    });

    ws.addEventListener('message', (event) => {
      if (this.socket !== ws || this.disposed || typeof event.data !== 'string') {
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(event.data);
      } catch {
        return;
      }
      for (const listener of this.listeners) {
        listener(parsed);
      }
    });

    ws.addEventListener('close', () => {
      if (this.socket !== ws) {
        return;
      }
      this.socket = undefined;
      this.setStatus('disconnected');
      this.scheduleReconnect();
    });

    ws.addEventListener('error', () => {
      if (this.socket === ws) {
        ws.close();
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.disposed || !this.started || this.reconnectTimer !== undefined) {
      return;
    }
    const delay = this.backoffMs;
    this.backoffMs = Math.min(this.backoffMs * 2, MAX_BACKOFF_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connect();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== undefined) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
  }

  private closeSocket(): void {
    const ws = this.socket;
    this.socket = undefined;
    if (ws) {
      ws.close();
    }
  }

  private setStatus(next: CloudStreamStatus): void {
    if (this.currentStatus === next) {
      return;
    }
    this.currentStatus = next;
    this.statusEmitter.fire(next);
  }
}

function toWebSocketUrl(serverUrl: string, token: string): string {
  try {
    const parsed = new URL(serverUrl);
    parsed.protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    const basePath = parsed.pathname.replace(/\/+$/u, '');
    parsed.pathname = `${basePath}/v1/stream`;
    parsed.searchParams.set('token', token);
    return parsed.toString();
  } catch {
    return '';
  }
}
