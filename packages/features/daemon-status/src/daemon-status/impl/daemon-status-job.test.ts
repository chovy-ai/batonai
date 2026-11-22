import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { Emitter } from '@batonai/bedrock/event';
import { IDaemonInfoDataService } from '@batonai/data-service';
import {
  DaemonRequestError,
  type DaemonStreamStatus,
  IDaemonStreamService,
  ILifecycleService,
  LifecyclePhase,
  StatusCode,
} from '@batonai/infra';
import { configureLifecycle } from '@batonai/infra/register';
import { expect, it, vi } from 'vitest';
import { configureDaemonStatusFeature, daemonStatusJobs } from '../../register';
import { expectAnemicModel } from '../../test-support/model-assertions';
import { IDaemonStatusService } from '../daemon-status.interface';

it('boots the status feature headlessly and refreshes and disposes its subscriptions', async () => {
  let status: DaemonStreamStatus = 'connecting';
  const changes = new Emitter<[DaemonStreamStatus]>();
  const getInfo = vi.fn(async (_signal?: AbortSignal) => ({
    version: 'test',
    hostname: 'localhost',
    pid: 42,
    startedAt: new Date(0),
  }));
  const refreshes = new Set<(signal: AbortSignal) => Promise<void>>();
  const registry = configureLifecycle(new ServiceRegistry())
    .registerInstance(IDaemonInfoDataService, { _serviceBrand: undefined, getInfo })
    .registerInstance(IDaemonStreamService, {
      _serviceBrand: undefined,
      get status() {
        return status;
      },
      onDidChangeStatus: changes.event,
      onResync: (refresh) => {
        refreshes.add(refresh);
        return {
          dispose: () => {
            refreshes.delete(refresh);
          },
        };
      },
      subscribe: () => ({ ready: Promise.resolve(true), dispose() {} }),
      start() {},
      dispose() {},
    });
  const container = new InstantiationService(configureDaemonStatusFeature(registry));
  try {
    const lifecycle = getService(container, ILifecycleService);
    const feature = getService(container, IDaemonStatusService);
    expectAnemicModel(feature.model);
    expect(getInfo).not.toHaveBeenCalled();

    lifecycle.registerJobs(daemonStatusJobs);
    const boot = lifecycle.boot();
    await lifecycle.when(LifecyclePhase.Ready);
    status = 'connected';
    changes.fire(status);
    await vi.waitFor(() => expect(feature.model.info?.pid).toBe(42));

    await Promise.all([...refreshes].map((refresh) => refresh(new AbortController().signal)));
    expect(getInfo).toHaveBeenCalledTimes(2);
    status = 'disconnected';
    changes.fire(status);
    expect(feature.model.status).toBe('disconnected');

    getInfo.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.exampleNotFound, 'Missing metadata', 'trace-test'),
    );
    status = 'connected';
    changes.fire(status);
    await vi.waitFor(() =>
      expect(feature.model.error).toEqual({
        message: 'Missing metadata',
        diagnostic: 'Missing metadata（code 299001，trace trace-test）',
      }),
    );
    changes.fire(status);
    await vi.waitFor(() => expect(feature.model.error).toBeUndefined());
    await boot;
  } finally {
    container.dispose();
    changes.dispose();
  }
  expect(refreshes.size).toBe(0);
  expect(getInfo.mock.lastCall?.[0]?.aborted).toBe(true);
});
