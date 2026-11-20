import { Disposable } from '@batonai/bedrock/dispose';
import type { DesktopBridgeApi, IDesktopBridgeService } from '../desktop-bridge.interface';

export class DesktopBridgeService extends Disposable implements IDesktopBridgeService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly api: DesktopBridgeApi) {
    super();
  }

  getDaemonEndpoint() {
    return this.api.getDaemonEndpoint();
  }

  onNativeNavigation(listener: (destination: string) => void) {
    return this.api.onNativeNavigation(listener);
  }
}
