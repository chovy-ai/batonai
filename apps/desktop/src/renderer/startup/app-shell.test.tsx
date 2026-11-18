/** @vitest-environment happy-dom */

import { defer } from '@batonai/bedrock/promise';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { DesktopBridgeApi } from '../desktop-bridge/desktop-bridge.interface';
import { createRendererServices } from '../services';
import { AppShell } from './app-shell';
import { AppStartup } from './index';

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);

it('renders startup and named job failure and retries with a new container', async () => {
  const firstReady = defer();
  let attempts = 0;
  const disposed = vi.fn();
  class ProbeJob extends LifecycleJob {
    static readonly deps = [] as const;
    protected readonly _name = 'probe';

    protected _executePhase(phase: LifecyclePhase): void {
      if (phase === LifecyclePhase.Ready && ++attempts === 1) {
        this.waitFor(phase, firstReady.promise);
      }
    }

    override dispose(): void {
      disposed();
      super.dispose();
    }
  }
  const bridge: DesktopBridgeApi = {
    getDaemonConfig: async () => {
      throw new Error('No transport in this test');
    },
    onNativeNavigation: () => () => {},
  };
  const startup = new AppStartup(
    () => createRendererServices(bridge),
    [[LifecyclePhase.Ready, ProbeJob]],
    false,
  );
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  try {
    const initial = act(() => root.render(<AppShell startup={startup} />));
    await initial;
    expect(element.textContent).toContain('正在启动 BatonAI');

    await act(async () => {
      startup.start();
      await vi.waitFor(() => expect(attempts).toBe(1));
      firstReady.reject(new Error('Test startup failure'));
      await vi.waitFor(() => expect(startup.model.state.status).toBe('failed'));
    });
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('probe');
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Test startup failure');
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining('"probe" failed'),
      expect.objectContaining({ message: 'Test startup failure' }),
    );

    const failedContainer = startup.model.container;
    await act(async () => {
      element.querySelector('button')?.click();
      await vi.waitFor(() => expect(startup.model.state.status).toBe('running'));
    });
    expect(startup.model.container).not.toBe(failedContainer);
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelector('main')?.className).toContain('max-w-3xl');
    expect(element.textContent).toContain('连接中');
  } finally {
    await act(() => root.unmount());
    startup.dispose();
    element.remove();
    logged.mockRestore();
  }
  expect(disposed).toHaveBeenCalledTimes(2);
});
