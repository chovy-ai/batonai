import { defer } from '@batonai/bedrock/promise';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import type { DesktopBridgeApi } from '../../desktop-bridge/desktop-bridge.interface';
import { createRendererServices } from '../../services';
import { AppStartup } from './app-startup';

it('reports a named job failure and retries with a new container', async () => {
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
    chooseDirectory: async () => undefined,
    getPathForFile: () => undefined,
    getDaemonEndpoint: async () => {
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
  try {
    expect(startup.model.state.status).toBe('starting');
    expect(startup.model.container).toBeUndefined();

    startup.start();
    await vi.waitFor(() => expect(attempts).toBe(1));
    firstReady.reject(new Error('Test startup failure'));
    await vi.waitFor(() => expect(startup.model.state.status).toBe('failed'));
    const failed = startup.model.state;
    expect(failed.status === 'failed' && failed.job).toBe('probe');
    expect(failed.status === 'failed' && failed.error.message).toBe('Test startup failure');
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining('"probe" failed'),
      expect.objectContaining({ message: 'Test startup failure' }),
    );

    const failedContainer = startup.model.container;
    startup.restart();
    await vi.waitFor(() => expect(startup.model.state.status).toBe('running'));
    expect(startup.model.container).toBeDefined();
    expect(startup.model.container).not.toBe(failedContainer);
    expect(disposed).toHaveBeenCalledTimes(1);
  } finally {
    startup.dispose();
  }
  expect(startup.model.container).toBeUndefined();
  expect(disposed).toHaveBeenCalledTimes(2);
});
