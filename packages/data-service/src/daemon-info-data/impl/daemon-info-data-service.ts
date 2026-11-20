import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { DaemonService } from '@batonai/proto/daemon/v1';
import type { DaemonInfo, IDaemonInfoDataService } from '../daemon-info-data.interface';
import { mapDaemonInfo, mapDaemonInfoError } from './daemon-info-mapper';

export class DaemonInfoDataService extends Disposable implements IDaemonInfoDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async getInfo(signal?: AbortSignal): Promise<DaemonInfo> {
    try {
      const client = await this.transport.createClient(DaemonService);
      const response = await client.getInfo({}, { signal, timeoutMs: 5000 });
      if (response.code !== 0) {
        throw new Error(response.msg);
      }
      return mapDaemonInfo(response);
    } catch (cause) {
      signal?.throwIfAborted();
      throw mapDaemonInfoError(cause);
    }
  }
}
