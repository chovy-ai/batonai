import { Disposable } from '@batonai/bedrock/dispose';
import type { IHostFileService } from '@batonai/infra';
import { IDesktopBridgeService } from '../../desktop-bridge/contract/desktop-bridge.interface';

export class HostFileService extends Disposable implements IHostFileService {
  static readonly deps = [IDesktopBridgeService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly bridge: IDesktopBridgeService) {
    super();
  }

  chooseDirectory(): Promise<string | undefined> {
    return this.bridge.chooseDirectory();
  }

  chooseWorkspaceResource(kind: 'file' | 'directory'): Promise<string | undefined> {
    return this.bridge.chooseWorkspaceResource(kind);
  }

  openDirectoryInEditor(path: string): Promise<void> {
    return this.bridge.openDirectoryInEditor(path);
  }

  getPathForFile(file: File): string | undefined {
    return this.bridge.getPathForFile(file);
  }
}
