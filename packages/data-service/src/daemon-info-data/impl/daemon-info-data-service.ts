import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { DaemonService } from '@batonai/proto/daemon/v1';
import type { DaemonInfo, IDaemonInfoDataService } from '../daemon-info-data.interface';
import { mapDaemonInfo } from './daemon-info-mapper';

export class DaemonInfoDataService extends Disposable implements IDaemonInfoDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async getInfo(signal?: AbortSignal): Promise<DaemonInfo> {
    const client = await this.transport.createClient(DaemonService);
    return mapDaemonInfo(await client.getInfo({}, { signal, timeoutMs: 5000 }));
  }
}
