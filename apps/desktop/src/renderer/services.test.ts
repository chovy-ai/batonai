import {
  IAgentDataService,
  IAgentDraftDataService,
  IAgentMemoryDataService,
  IAgentPresentationDataService,
  ISkillDataService,
} from '@batonai/data-service';
import { IAgentService } from '@batonai/feature-agent';
import { IDaemonEndpointService } from '@batonai/infra';
import { expect, it } from 'vitest';
import {
  type DesktopBridgeApi,
  IDesktopBridgeService,
} from './desktop-bridge/desktop-bridge.interface';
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
      const agent = accessor.get(IAgentService);
      expect(agent.agents.status).toBe('idle');
      expect(agent.skills.status).toBe('idle');
      expect(agent.providers.providerLoad.status).toBe('idle');
      for (const id of [
        IAgentDataService,
        IAgentDraftDataService,
        IAgentMemoryDataService,
        IAgentPresentationDataService,
        ISkillDataService,
      ]) {
        expect(rendererServiceIds).toContain(id);
      }
      return accessor.get(IDesktopBridgeService);
    });
    const jobNames: string[] = [];
    for (const [, Job] of rendererJobs) {
      const job = container.createInstance(Job);
      expect(job.name).toBeTruthy();
      jobNames.push(job.name);
      job.dispose();
    }
    expect(jobNames).toContain('load-agent-catalog');
    await expect(bridge.getDaemonEndpoint()).resolves.toEqual(config);
    const endpoint = container.invokeFunction((accessor) => accessor.get(IDaemonEndpointService));
    await expect(endpoint.resolve()).resolves.toEqual(config);
  } finally {
    container.dispose();
  }
});
