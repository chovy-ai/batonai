import { Disposable } from '@batonai/bedrock/dispose';
import type { IHostWebPreviewService, WebPreviewCommand } from '@batonai/infra/host-web-preview';
import { IDesktopBridgeService } from '../../desktop-bridge/contract/desktop-bridge.interface';

export class HostWebPreviewService extends Disposable implements IHostWebPreviewService {
  static readonly deps = [IDesktopBridgeService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly bridge: IDesktopBridgeService) {
    super();
  }

  updateWebPreview(command: WebPreviewCommand): Promise<void> {
    return this.bridge.updateWebPreview(command);
  }
}
