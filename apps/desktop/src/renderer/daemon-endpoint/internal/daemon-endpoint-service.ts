import { Disposable } from '@batonai/bedrock/dispose';
import type { IDaemonEndpointService } from '@batonai/infra';
import { IDesktopBridgeService } from '../../desktop-bridge/contract/desktop-bridge.interface';

export class DaemonEndpointService extends Disposable implements IDaemonEndpointService {
  static readonly deps = [IDesktopBridgeService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly bridge: IDesktopBridgeService) {
    super();
  }

  resolve() {
    return this.bridge.getDaemonEndpoint();
  }
}
