import { format } from 'node:util';
import { Disposable } from '@batonai/bedrock/dispose';
import {
  ClientFrameSchema,
  type NativeRequest,
  ServerFrameSchema,
} from '@batonai/proto/daemon/v1/stream';
import {
  create,
  fromBinary,
  fromJsonString,
  type MessageInitShape,
  toBinary,
  toJsonString,
} from '@bufbuild/protobuf';
import WebSocket from 'ws';
import { ICertificateService } from '../../certificate/contract/certificate.interface';
import { IDaemonProcessService } from '../../daemon-process/contract/daemon-process.interface';
import { IDesktopEnvironmentService } from '../../desktop-environment/contract/desktop-environment.interface';

type SendFrame = (kind: MessageInitShape<typeof ClientFrameSchema>['kind']) => void;

export class ConnectionManager extends Disposable {
  static readonly deps = [
    IDesktopEnvironmentService,
    IDaemonProcessService,
    ICertificateService,
  ] as const;
  private socket?: WebSocket;
  private retry?: ReturnType<typeof setTimeout>;
  private heartbeat?: ReturnType<typeof setTimeout>;
  private failures = 0;
  private after = 0n;
  private active = false;
  private disposed = false;
  private operations = Promise.resolve();

  constructor(
    private readonly handleNative: (
      request: NativeRequest,
      seq: bigint,
      send: SendFrame,
    ) => Promise<void>,
    private readonly environment: IDesktopEnvironmentService,
    private readonly daemon: IDaemonProcessService,
    private readonly certificates: ICertificateService,
  ) {
    super();
  }

  start(): void {
    if (this.active || this.disposed) {
      return;
    }
    this.active = true;
    this.connect();
  }

  private connect(): void {
    try {
      const { wsUrl, token } = this.daemon.getDaemonEndpoint();
      const socket = new WebSocket(
        wsUrl,
        this.environment.development ? 'batonai.v1.json' : 'batonai.v1.proto',
        {
          ...this.certificates.tlsOptions(this.daemon.getCertificate()),
          headers: { Authorization: `Bearer ${token}` },
          handshakeTimeout: 5000,
          maxPayload: 1 << 20,
          perMessageDeflate: false,
        },
      );
      socket.binaryType = 'arraybuffer';
      this.socket = socket;
      socket.on('open', () => {
        this.failures = 0;
        this.armHeartbeat(socket);
        this.resume(socket);
      });
      socket.on('message', (data, binary) => {
        if (socket !== this.socket) {
          return;
        }
        this.armHeartbeat(socket);
        this.operations = this.operations
          .then(() => this.receive(socket, data, binary))
          .catch((error: unknown) => {
            process.stderr.write(`${format('Daemon native stream frame failed', error)}\n`);
            socket.terminate();
          });
      });
      socket.on('error', (error) =>
        process.stderr.write(`Daemon native stream disconnected ${error.message}\n`),
      );
      socket.once('close', () => {
        if (socket !== this.socket) {
          return;
        }
        clearTimeout(this.heartbeat);
        this.socket = undefined;
        this.scheduleReconnect();
      });
    } catch (error) {
      process.stderr.write(`${format('Daemon native stream unavailable', error)}\n`);
      this.scheduleReconnect();
    }
  }

  private async receive(
    socket: WebSocket,
    data: WebSocket.RawData,
    binary: boolean,
  ): Promise<void> {
    if (socket !== this.socket || this.disposed) {
      return;
    }
    const frame = binary
      ? fromBinary(ServerFrameSchema, new Uint8Array(data as ArrayBuffer))
      : fromJsonString(ServerFrameSchema, data.toString());
    const { kind, seq } = frame;
    if (kind.case === 'resyncRequired') {
      this.after = seq;
      this.resume(socket);
      return;
    }
    if (kind.case !== 'nativeRequest' || seq <= this.after) {
      return;
    }
    this.after = seq;
    await this.handleNative(kind.value, seq, (kind) => {
      if (socket === this.socket) {
        this.send(socket, kind);
      }
    });
  }

  private resume(socket: WebSocket): void {
    this.send(socket, { case: 'resume', value: { afterSeq: this.after } });
  }

  private send(socket: WebSocket, kind: MessageInitShape<typeof ClientFrameSchema>['kind']): void {
    if (socket.readyState !== WebSocket.OPEN) {
      return;
    }
    const frame = create(ClientFrameSchema, { kind });
    socket.send(
      this.environment.development
        ? toJsonString(ClientFrameSchema, frame, { useProtoFieldName: true })
        : toBinary(ClientFrameSchema, frame),
    );
  }

  private armHeartbeat(socket: WebSocket): void {
    clearTimeout(this.heartbeat);
    this.heartbeat = setTimeout(() => socket.terminate(), 30_000);
  }

  private scheduleReconnect(): void {
    if (this.disposed) {
      return;
    }
    const delay = Math.min(
      500 * 2 ** Math.min(this.failures++, 5) * (1 + Math.random() * 0.2),
      10_000,
    );
    this.retry = setTimeout(() => this.connect(), delay);
  }

  override dispose(): void {
    this.disposed = true;
    clearTimeout(this.retry);
    clearTimeout(this.heartbeat);
    const socket = this.socket;
    this.socket = undefined;
    socket?.terminate();
    super.dispose();
  }
}
