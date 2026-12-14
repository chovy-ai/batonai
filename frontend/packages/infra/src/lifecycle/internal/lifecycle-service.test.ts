import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { defer } from '@batonai/bedrock/promise';
import { expect, it } from 'vitest';
import { LifecycleJob } from '../../lifecycle-job/lifecycle-job';
import { configureLifecycle } from '../../register';
import { ILifecycleService, LifecyclePhase } from '../contract/lifecycle.interface';

function createLifecycle() {
  const container = new InstantiationService(configureLifecycle(new ServiceRegistry()));
  return { container, lifecycle: getService(container, ILifecycleService) };
}

it('runs jobs concurrently within a phase and catches up a job added during that phase', async () => {
  const { container, lifecycle } = createLifecycle();
  const events: string[] = [];
  const release = defer();
  const firstReady = defer();
  class FirstJob extends LifecycleJob {
    protected readonly _name = 'first';

    protected _executePhase(phase: LifecyclePhase): void {
      events.push(`first:${phase}`);
      if (phase === LifecyclePhase.Ready) {
        firstReady.resolve();
        this.waitFor(phase, release.promise);
      }
    }
  }
  class ParallelJob extends LifecycleJob {
    protected readonly _name = 'parallel';

    protected _executePhase(phase: LifecyclePhase): void {
      events.push(`parallel:${phase}`);
    }
  }
  class LaterJob extends LifecycleJob {
    protected readonly _name = 'later';

    protected _executePhase(phase: LifecyclePhase): void {
      events.push(`later:${phase}`);
    }
  }
  try {
    lifecycle.registerJobs([
      [LifecyclePhase.Ready, FirstJob],
      [LifecyclePhase.Ready, ParallelJob],
    ]);
    const boot = lifecycle.boot();
    await firstReady.promise;
    expect(events).toEqual(['first:200', 'parallel:200']);

    const later = lifecycle.addJob(new LaterJob());
    release.resolve();
    await lifecycle.when(LifecyclePhase.Ready);
    expect(events.slice(2)).toEqual(['later:100', 'later:200']);
    later.dispose();

    await boot;
    expect(lifecycle.state).toEqual({ status: 'running', phase: LifecyclePhase.Eventually });
    expect(lifecycle.cost.first?.['200']).toBeGreaterThanOrEqual(0);
    expect(events).not.toContain('later:300');
  } finally {
    container.dispose();
  }
});

it('reports the failed job and stops even when another barrier is still pending', async () => {
  const { container, lifecycle } = createLifecycle();
  const failure = new Error('settings unavailable');
  class HangingJob extends LifecycleJob {
    protected readonly _name = 'pending';

    protected _executePhase(phase: LifecyclePhase): void {
      this.waitFor(phase, new Promise<never>(() => {}));
    }
  }
  class FailingJob extends LifecycleJob {
    protected readonly _name = 'settings';

    protected _executePhase(phase: LifecyclePhase): void {
      this.waitFor(phase, Promise.reject(failure));
    }
  }
  try {
    lifecycle.registerJobs([
      [LifecyclePhase.Starting, HangingJob],
      [LifecyclePhase.Starting, FailingJob],
    ]);
    const ready = expect(lifecycle.when(LifecyclePhase.Ready)).rejects.toBe(failure);
    await lifecycle.boot();
    await ready;
    expect(lifecycle.state).toEqual({
      status: 'failed',
      phase: LifecyclePhase.Starting,
      job: 'settings',
      error: failure,
    });
  } finally {
    container.dispose();
  }
});

it('releases the phase barrier for a dynamic job removed while it is waiting', async () => {
  const { container, lifecycle } = createLifecycle();
  const entered = defer();
  const pending = defer();
  class RemovedJob extends LifecycleJob {
    protected readonly _name = 'removed';

    protected _executePhase(phase: LifecyclePhase): void {
      if (phase === LifecyclePhase.Starting) {
        this.waitFor(phase, pending.promise);
        entered.resolve();
      }
    }
  }
  try {
    const remove = lifecycle.addJob(new RemovedJob());
    const boot = lifecycle.boot();
    await entered.promise;
    remove.dispose();
    await boot;
    pending.reject(new Error('Removed work failed after disposal'));
    await Promise.resolve();
    expect(lifecycle.state).toEqual({ status: 'running', phase: LifecyclePhase.Eventually });
  } finally {
    container.dispose();
  }
});
