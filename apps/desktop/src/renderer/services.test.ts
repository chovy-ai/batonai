import { type DesktopBridgeApi, IDesktopBridgeService } from '@batonai/core';
import { expect, it } from 'vitest';
import { createRendererServices, rendererServiceIds } from './services';

it('creates every renderer service and forwards calls to the preload API', async () => {
  const config = {
    baseUrl: 'https://127.0.0.1:1',
    wsUrl: 'wss://127.0.0.1:1/stream',
    token: 'test',
  };
  const api: DesktopBridgeApi = {
    getDaemonConfig: async () => config,
    onNativeNavigation: () => () => {},
  };
  const container = createRendererServices(api);
  try {
    const bridge = container.invokeFunction((accessor) => {
      for (const id of rendererServiceIds) {
        expect(accessor.get<(typeof id)['type']>(id)).toBeDefined();
      }
      return accessor.get(IDesktopBridgeService);
    });
    await expect(bridge.getDaemonConfig()).resolves.toEqual(config);
  } finally {
    container.dispose();
  }
});
