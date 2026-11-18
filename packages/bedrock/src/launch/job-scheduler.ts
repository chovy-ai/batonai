import { assert } from '../assert';
import { type GetLeadingNonServiceArgs, IInstantiationService } from '../di';
import { Disposable, type IDisposable, makeSafeDisposable } from '../dispose';
import { Emitter } from '../event';
import { type Deferred, defer } from '../promise';
import type { AbstractJob } from './abstract-job';
import { CostRecorder, type StartupCost } from './cost-recorder';

export class JobFailure<Phase> extends Error {
  constructor(
    readonly phase: Phase,
    readonly job: string,
    readonly error: Error,
  ) {
    super(error.message, { cause: error });
  }
}

type JobEntry<T, K extends T> = {
  readonly job: AbstractJob<T, K>;
  readonly removed: Deferred<void>;
  replay?: Promise<void>;
};

export class JobScheduler<T, K extends T = T> extends Disposable {
  static readonly deps = [IInstantiationService] as const;
  /** Keyed by instance so several managers can own jobs with the same name. */
  private readonly jobs = new Map<AbstractJob<T, K>, JobEntry<T, K>>();
  private readonly registered = new Map<K, { name: string; create: () => AbstractJob<T, K> }[]>();
  private readonly completed: K[] = [];
  private readonly pending = new Set<Promise<void>>();
  private readonly failureEvent = this._register(new Emitter<[JobFailure<K>]>());
  readonly onDidFail = this.failureEvent.event;
  private readonly costs = new CostRecorder();
  private readonly interrupted = defer();
  private active?: K;
  private failure?: JobFailure<K>;
  private disposed = false;

  constructor(
    private phase: K,
    private readonly instantiation: IInstantiationService,
  ) {
    super();
  }

  get currentPhase(): K {
    return this.phase;
  }

  get cost(): StartupCost {
    return this.costs.snapshot();
  }

  getCost(): string {
    return JSON.stringify(this.cost);
  }

  registerJob<Ctor extends new (...args: never[]) => AbstractJob<T, K>>(
    phase: K,
    ctor: Ctor,
    ...args: GetLeadingNonServiceArgs<ConstructorParameters<Ctor>>
  ): void {
    assert(!this.disposed, 'Job scheduler is disposed.');
    assert(this.active !== phase && !this.completed.includes(phase), 'Job phase already started.');
    const registrations = this.registered.get(phase) ?? [];
    const instantiate = ctor as unknown as new (...args: unknown[]) => AbstractJob<T, K>;
    registrations.push({
      name: ctor.name,
      create: () => this.instantiation.createInstance(instantiate, ...args),
    });
    this.registered.set(phase, registrations);
  }

  addJob(job: AbstractJob<T, K>): IDisposable {
    const entry = this.own(job);
    const phases = this.active === undefined ? this.completed : [...this.completed, this.active];
    if (phases.length > 0) {
      const replay = [...phases].reduce(
        (ready, phase) => ready.then(() => this.run(entry, phase)),
        Promise.resolve(),
      );
      entry.replay = replay;
      this.track(replay);
    }
    return makeSafeDisposable(() => {
      if (this.jobs.get(job) === entry) {
        this.removeJob(job);
      }
    });
  }

  removeJob(job: AbstractJob<T, K>): void {
    const entry = this.jobs.get(job);
    if (entry) {
      this.jobs.delete(job);
      entry.removed.resolve();
      entry.job.dispose();
    }
  }

  prepare(phase: K): boolean {
    assert(!this.disposed, 'Job scheduler is disposed.');
    assert(this.active === undefined, 'Wait for the active job phase first.');
    assert(!this.completed.includes(phase), 'Job phase already completed.');
    this.active = phase;
    const existing = [...this.jobs.values()];
    const constructors = this.registered.get(phase) ?? [];
    this.registered.delete(phase);
    for (const { name, create } of constructors) {
      try {
        existing.push(this.own(create()));
      } catch (error) {
        this.fail(phase, name, error);
        break;
      }
    }
    for (const entry of existing) {
      const pending = entry.replay
        ? entry.replay.then(() => this.run(entry, phase))
        : this.run(entry, phase);
      if (pending) {
        this.track(pending);
      }
    }
    return this.pending.size > 0;
  }

  advanceToPhase(phase: K): void {
    if (this.failure) {
      throw this.failure;
    }
    assert(
      (this.active === undefined || this.active === phase) && this.pending.size === 0,
      'Job phase is still running.',
    );
    assert(!this.completed.includes(phase), 'Job phase already completed.');
    this.completed.push(phase);
    this.phase = phase;
    this.active = undefined;
  }

  async wait(phase: K): Promise<void> {
    while (!this.disposed && !this.failure && this.pending.size > 0) {
      await Promise.race([Promise.all(this.pending), this.interrupted.promise]);
    }
    if (!this.disposed) {
      this.advanceToPhase(phase);
    }
  }

  private own(job: AbstractJob<T, K>): JobEntry<T, K> {
    assert(!this.disposed, 'Job scheduler is disposed.');
    assert(!this.jobs.has(job), 'Job is already scheduled.');
    const entry = { job, removed: defer() };
    this.jobs.set(job, entry);
    return entry;
  }

  private run(entry: JobEntry<T, K>, phase: K): Promise<void> | undefined {
    const { job, removed } = entry;
    if (this.disposed || this.failure || this.jobs.get(job) !== entry) {
      return;
    }
    const start = this.costs.start();
    try {
      job.prepare(phase);
      if (job.shouldWait(phase)) {
        const wait = job.wait(phase).then(
          () => {
            if (this.jobs.get(job) === entry) {
              this.costs.record(job.name, String(phase), start);
            }
          },
          (error: unknown) => {
            if (this.jobs.get(job) === entry) {
              this.fail(phase, job.name, error);
            }
          },
        );
        return Promise.race([wait, removed.promise]);
      }
      this.costs.record(job.name, String(phase), start);
    } catch (error) {
      void job.wait(phase).catch(() => {});
      this.fail(phase, job.name, error);
    }
  }

  private track(pending: Promise<void>): void {
    this.pending.add(pending);
    void pending.then(() => this.pending.delete(pending));
  }

  private fail(phase: K, job: string, cause: unknown): void {
    if (this.disposed || this.failure) {
      return;
    }
    const error = cause instanceof Error ? cause : new Error(String(cause));
    this.failure = new JobFailure(phase, job, error);
    this.interrupted.resolve();
    this.failureEvent.fire(this.failure);
  }

  override dispose(): void {
    this.disposed = true;
    this.interrupted.resolve();
    this.registered.clear();
    this.pending.clear();
    try {
      for (const { job, removed } of this.jobs.values()) {
        removed.resolve();
        this._register(job);
      }
      this.jobs.clear();
    } finally {
      super.dispose();
    }
  }
}
