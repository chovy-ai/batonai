import {
  IAgentConversationDataService,
  IDelegationDataService,
  IFileDataService,
  IMemoryDataService,
  IProviderDataService,
  ISkillDataService,
} from '@batonai/data-service';
import { IDaemonEndpointService } from '@batonai/infra';
import { expect, it } from 'vitest';
import {
  type DesktopBridgeApi,
  IDesktopBridgeService,
} from './desktop-bridge/contract/desktop-bridge.interface';
import { createRendererServices, rendererJobs, rendererServiceIds } from './services';

it('creates every renderer service and job and forwards calls to preload', async () => {
  const config = {
    baseUrl: 'https://127.0.0.1:1',
    wsUrl: 'wss://127.0.0.1:1/stream',
    token: 'test',
  };
  const api: DesktopBridgeApi = {
    chooseDirectory: async () => undefined,
    chooseWorkspaceResource: async () => undefined,
    openDirectoryInEditor: async () => undefined,
    updateWebPreview: async () => undefined,
    getPathForFile: () => undefined,
    getDaemonEndpoint: async () => config,
    onNativeNavigation: () => () => {},
  };
  const container = createRendererServices(api);
  try {
    const bridge = container.invokeFunction((accessor) => {
      for (const id of rendererServiceIds) {
        expect(accessor.get<(typeof id)['type']>(id)).toBeDefined();
      }
      for (const id of [
        IAgentConversationDataService,
        IDelegationDataService,
        IFileDataService,
        IMemoryDataService,
        IProviderDataService,
        ISkillDataService,
      ]) {
        expect(rendererServiceIds).toContain(id);
      }
      return accessor.get(IDesktopBridgeService);
    });
    for (const [, Job] of rendererJobs) {
      const job = container.createInstance(Job);
      expect(job.name).toBeTruthy();
      job.dispose();
    }
    await expect(bridge.getDaemonEndpoint()).resolves.toEqual(config);
    const endpoint = container.invokeFunction((accessor) => accessor.get(IDaemonEndpointService));
    await expect(endpoint.resolve()).resolves.toEqual(config);
  } finally {
    container.dispose();
  }
});
