import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, type IDisposable, MutableDisposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import { JobScheduler, type StartupCost } from '@batonai/bedrock/launch';
import { type Deferred, defer } from '@batonai/bedrock/promise';
import { PriorityLevel, schedulerCallback } from '@batonai/bedrock/scheduler';
import type { LifecycleJob } from '../../lifecycle-job/lifecycle-job';
import {
  type ILifecycleService,
  type JobContribution,
  LifecyclePhase,
  type LifecycleState,
} from '../contract/lifecycle.interface';

export class LifecycleService extends Disposable implements ILifecycleService {
  static readonly deps = [IInstantiationService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly scheduler: JobScheduler<LifecyclePhase>;
  private readonly idle = this._register(new MutableDisposable<IDisposable>());
  private readonly changed = this._register(new Emitter<[LifecycleState]>());
  readonly onDidChangeState = this.changed.event;
  private current: LifecycleState = { status: 'starting', phase: undefined };
  private readonly waiters = new Map<LifecyclePhase, Deferred<void>>();
  private completed?: LifecyclePhase;
  private started?: Promise<void>;
  private disposed = false;

  constructor(instantiation: IInstantiationService) {
    super();
    this.scheduler = this._register(
      instantiation.createInstance(JobScheduler<LifecyclePhase>, LifecyclePhase.Starting),
    );
    this._register(
      this.scheduler.onDidFail(({ phase, job, error }) => this.fail(phase, job, error)),
    );
  }

  get state(): LifecycleState {
    return this.current;
  }

  get cost(): StartupCost {
    return this.scheduler.cost;
  }

  when(phase: LifecyclePhase): Promise<void> {
    if (this.completed !== undefined && this.completed >= phase) {
      return Promise.resolve();
    }
    if (this.disposed) {
      return Promise.reject(new Error('Renderer lifecycle was disposed'));
    }
    if (this.current.status === 'failed') {
      return Promise.reject(this.current.error);
    }
    const waiter = this.waiters.get(phase) ?? defer();
    this.waiters.set(phase, waiter);
    return waiter.promise;
  }

  registerJobs(jobs: readonly JobContribution[]): void {
    if (this.started || this.disposed) {
      throw new Error('Register static jobs before boot');
    }
    for (const [phase, Job] of jobs) {
      this.scheduler.registerJob(phase, Job);
    }
  }

  addJob(job: LifecycleJob): IDisposable {
    return this.scheduler.addJob(job);
  }

  boot(): Promise<void> {
    this.started ??= Promise.resolve().then(() => this.run());
    return this.started;
  }

  private async run(): Promise<void> {
    const phases = Object.values(LifecyclePhase).sort((left, right) => left - right);
    for (const phase of phases) {
      if (this.disposed || this.current.status === 'failed') {
        return;
      }
      if (!(await this.runPhase(phase))) {
        return;
      }
    }
  }

  private async runPhase(phase: LifecyclePhase): Promise<boolean> {
    try {
      if (phase === LifecyclePhase.Eventually) {
        await this.waitForIdle();
        if (this.disposed || this.current.status === 'failed') {
          return false;
        }
      }
      this.scheduler.prepare(phase);
      await this.scheduler.wait(phase);
    } catch (cause) {
      this.fail(phase, 'JobScheduler', cause instanceof Error ? cause : new Error(String(cause)));
      return false;
    }
    if (this.disposed || this.current.status === 'failed') {
      return false;
    }
    this.completed = phase;
    this.publish({ status: 'running', phase });
    for (const [target, waiter] of this.waiters) {
      if (target <= phase) {
        this.waiters.delete(target);
        waiter.resolve();
      }
    }
    return true;
  }

  private waitForIdle(): Promise<void> {
    const { promise, resolve } = defer();
    const callback = schedulerCallback(() => resolve(), {
      priorityLevel: PriorityLevel.IdlePriority,
    });
    this.idle.value = {
      dispose() {
        callback.dispose();
        resolve();
      },
    };
    return promise;
  }

  private publish(state: LifecycleState): void {
    this.current = state;
    this.changed.fire(state);
  }

  private fail(phase: LifecyclePhase, job: string, error: Error): void {
    if (this.disposed || this.current.status === 'failed') {
      return;
    }
    this.idle.clear();
    this.rejectWaiters(error);
    this.publish({ status: 'failed', phase, job, error });
  }

  private rejectWaiters(error: Error): void {
    for (const waiter of this.waiters.values()) {
      waiter.reject(error);
    }
    this.waiters.clear();
  }

  override dispose(): void {
    this.disposed = true;
    this.rejectWaiters(new Error('Renderer lifecycle was disposed'));
    super.dispose();
  }
}
