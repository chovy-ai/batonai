import { DaemonService } from '@batonai/proto/daemon/v1';
import { createClient } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import { IDesktopBridge } from '../desktop-bridge/desktop-bridge.interface';
import type { DaemonInfo, IDaemonClient } from './daemon-client.interface';

export class DaemonClient implements IDaemonClient {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IDesktopBridge] as const;
  constructor(private readonly bridge: IDesktopBridge) {}
  async getInfo(signal?: AbortSignal): Promise<DaemonInfo> {
    const config = await this.bridge.getDaemonConfig();
    const client = createClient(
      DaemonService,
      createConnectTransport({
        baseUrl: config.baseUrl,
        useBinaryFormat: true,
        interceptors: [
          (next) => (request) => {
            request.header.set('Authorization', `Bearer ${config.token}`);
            return next(request);
          },
        ],
      }),
    );
    const info = await client.getInfo({}, { signal, timeoutMs: 5000 });
    if (!info.startedAt || info.pid > BigInt(Number.MAX_SAFE_INTEGER))
      throw new Error('Invalid daemon process information');
    return {
      version: info.version,
      pid: Number(info.pid),
      startedAt: new Date(Number(info.startedAt.seconds) * 1000 + info.startedAt.nanos / 1e6),
    };
  }
}
