import { IDaemonClient, IDaemonStream, IDesktopBridge } from '@batonai/core';
import { expect, it } from 'vitest';
import { createRendererServices } from './services';

it('creates every renderer service from the bridge contract', () => {
  const bridge: IDesktopBridge = {
    _serviceBrand: undefined,
    getDaemonConfig: async () => ({
      baseUrl: 'https://127.0.0.1:1',
      wsUrl: 'wss://127.0.0.1:1/stream',
      token: 'test',
    }),
    onNativeNavigation: () => () => {},
  };
  const container = createRendererServices(bridge);
  container.invokeFunction((a) => {
    expect(a.get(IDesktopBridge)).toBe(bridge);
    expect(a.get(IDaemonClient)).toBeDefined();
    expect(a.get(IDaemonStream)).toBeDefined();
  });
  container.dispose();
});
