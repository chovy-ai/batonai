import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { IHostWebPreviewService } from '@batonai/infra/host-web-preview';
import { expect, it } from 'vitest';
import { IDesktopBridgeService } from '../../desktop-bridge/contract/desktop-bridge.interface';
import { HostWebPreviewService } from './host-web-preview-service';

it('creates and disposes the host-web-preview service', () => {
  const container = new InstantiationService(
    new ServiceRegistry()
      .registerInstance(IDesktopBridgeService, {
        _serviceBrand: undefined,
        chooseDirectory: async () => undefined,
        chooseWorkspaceResource: async () => undefined,
        openDirectoryInEditor: async () => undefined,
        getDaemonEndpoint: async () => ({ baseUrl: '', wsUrl: '', token: '' }),
        getPathForFile: () => undefined,
        onNativeNavigation: () => () => undefined,
        updateWebPreview: async () => undefined,
      })
      .register(IHostWebPreviewService, HostWebPreviewService),
  );
  try {
    const service = getService(container, IHostWebPreviewService);
    expect(service).toBeDefined();
  } finally {
    container.dispose();
  }
});
