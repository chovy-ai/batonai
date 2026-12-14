import { defer } from '@batonai/bedrock/promise';
import { LifecycleJob, LifecyclePhase } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import type { DesktopBridgeApi } from '../../desktop-bridge/contract/desktop-bridge.interface';
import { createRendererServices } from '../../services';
import { AppStartup } from './app-startup';

it('reports a named job failure and retries with a new container', async () => {
  const firstReady = defer();
  let attempts = 0;
  const disposed = vi.fn();
  const render = vi.fn();
  const showFailure = vi.fn();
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
    chooseWorkspaceResource: async () => undefined,
    openDirectoryInEditor: async () => undefined,
    updateWebPreview: async () => undefined,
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
    () => ({
      showStarting() {},
      render,
      showFailure,
      dispose() {},
    }),
  );
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    expect(startup.model.state.status).toBe('starting');
    expect(startup.model.container).toBeUndefined();

    startup.start();
    await vi.waitFor(() => expect(attempts).toBe(1));
    expect(render).not.toHaveBeenCalled();
    firstReady.reject(new Error('Test startup failure'));
    await vi.waitFor(() => expect(startup.model.state.status).toBe('failed'));
    const failed = startup.model.state;
    expect(failed.status === 'failed' && failed.job).toBe('probe');
    expect(failed.status === 'failed' && failed.error.message).toBe('Test startup failure');
    expect(showFailure).toHaveBeenCalledOnce();
    expect(render).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining('"probe" failed'),
      expect.objectContaining({ message: 'Test startup failure' }),
    );

    const failedContainer = startup.model.container;
    startup.restart();
    await vi.waitFor(() => expect(render).toHaveBeenCalledOnce());
    expect(startup.model.container).toBeDefined();
    expect(startup.model.container).not.toBe(failedContainer);
    expect(render).toHaveBeenCalledWith(startup.model.container);
    expect(disposed).toHaveBeenCalledTimes(1);
  } finally {
    startup.dispose();
  }
  expect(startup.model.container).toBeUndefined();
  expect(disposed).toHaveBeenCalledTimes(2);
});

it('runs the render job after Ready and reports render failure before Restored', async () => {
  const ready = defer();
  const trace: string[] = [];
  const showFailure = vi.fn();
  class OrderJob extends LifecycleJob {
    static readonly deps = [] as const;
    protected readonly _name = 'order';

    protected _executePhase(phase: LifecyclePhase): void {
      if (phase === LifecyclePhase.Ready) {
        trace.push('ready');
        this.waitFor(phase, ready.promise);
      }
      if (phase === LifecyclePhase.Restored) {
        trace.push('restored');
      }
    }
  }
  const api = {
    chooseDirectory: async () => undefined,
    chooseWorkspaceResource: async () => undefined,
    openDirectoryInEditor: async () => undefined,
    updateWebPreview: async () => undefined,
    getPathForFile: () => undefined,
    getDaemonEndpoint: async () => {
      throw new Error('No transport in this test');
    },
    onNativeNavigation: () => () => {},
  };
  const failure = new Error('Render failed');
  const startup = new AppStartup(
    () => createRendererServices(api),
    [[LifecyclePhase.Ready, OrderJob]],
    false,
    () => ({
      showStarting() {},
      showFailure,
      dispose() {},
      render() {
        trace.push('render');
        throw failure;
      },
    }),
  );
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    startup.start();
    await vi.waitFor(() => expect(trace).toEqual(['ready']));
    ready.resolve();
    await vi.waitFor(() => expect(showFailure).toHaveBeenCalledOnce());
    expect(trace).toEqual(['ready', 'render']);
    expect(startup.model.state).toEqual({
      status: 'failed',
      phase: LifecyclePhase.Render,
      job: 'app-render',
      error: failure,
    });
  } finally {
    startup.dispose();
    logged.mockRestore();
  }
});
