import { Disposable } from '@batonai/bedrock/dispose';
import { DaemonService } from '@batonai/proto/daemon/v1';
import { createClient } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import { IDesktopBridgeService } from '../../desktop-bridge/desktop-bridge.interface';
import type { DaemonInfo, IDaemonClientService } from '../daemon-client.interface';

export class DaemonClientService extends Disposable implements IDaemonClientService {
  static readonly deps = [IDesktopBridgeService] as const;
  declare readonly _serviceBrand: undefined;
  constructor(
    private readonly useBinaryFormat: boolean,
    private readonly bridge: IDesktopBridgeService,
  ) {
    super();
  }
  private async client() {
    const config = await this.bridge.getDaemonConfig();
    return createClient(
      DaemonService,
      createConnectTransport({
        baseUrl: config.baseUrl,
        useBinaryFormat: this.useBinaryFormat,
        interceptors: [
          (next) => (request) => {
            request.header.set('Authorization', `Bearer ${config.token}`);
            return next(request);
          },
        ],
      }),
    );
  }
  async issueStreamTicket(signal?: AbortSignal): Promise<string> {
    const client = await this.client();
    const result = await client.issueStreamTicket({}, { signal, timeoutMs: 5000 });
    if (!result.ticket) {
      throw new Error('Daemon did not issue a stream ticket');
    }
    return result.ticket;
  }
  async getInfo(signal?: AbortSignal): Promise<DaemonInfo> {
    const client = await this.client();
    const info = await client.getInfo({}, { signal, timeoutMs: 5000 });
    if (!info.startedAt || info.pid > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error('Invalid daemon process information');
    }
    return {
      version: info.version,
      pid: Number(info.pid),
      startedAt: new Date(Number(info.startedAt.seconds) * 1000 + info.startedAt.nanos / 1e6),
    };
  }
}
