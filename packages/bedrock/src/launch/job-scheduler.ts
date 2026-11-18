import { assert, assertNotHere } from '../assert';
import { type GetLeadingNonServiceArgs, IInstantiationService } from '../di';
import type { AbstractJob } from './abstract-job';
import { CostRecorder } from './cost-recorder';

class JobDescriptor<T, K extends T> {
  readonly ctor: new (
    ...args: never[]
  ) => AbstractJob<T, K>;
  readonly staticArguments: unknown[];

  constructor(ctor: new (...args: never[]) => AbstractJob<T, K>, args: unknown[]) {
    this.ctor = ctor;
    this.staticArguments = args;
  }
}

export class JobScheduler<T, K extends T = T> {
  private readonly _jobPools: Map<string, AbstractJob<T, K>> = new Map();
  private readonly _costRecorder = new CostRecorder();
  private readonly _unconstructedJobs: Map<K, JobDescriptor<T, K>[]> = new Map();

  static readonly deps = [IInstantiationService] as const;
  constructor(
    private _currentPhase: K,
    private readonly _instantiationService: IInstantiationService,
  ) {}

  get currentPhase() {
    return this._currentPhase;
  }

  /**
   * 按需添加一个job，job会在phase时刻才进行实例化
   * @param phase job实例化时机
   * @param ctor job构造函数
   * @param args job构造静态参数
   */
  registerJob<Ctor extends new (...args: never[]) => AbstractJob<T, K>>(
    phase: K,
    ctor: Ctor,
    ...args: GetLeadingNonServiceArgs<ConstructorParameters<Ctor>>
  ) {
    const jobs = this._unconstructedJobs.get(phase) ?? [];
    jobs.push(new JobDescriptor(ctor, args));
    this._unconstructedJobs.set(phase, jobs);
  }

  /**
   * 添加一个构造好的job
   * @param job 任务
   */
  addJob(job: AbstractJob<T, K>) {
    assert(!this._jobPools.has(job.name), 'cant duplicate add job.');
    this._jobPools.set(job.name, job);
  }

  removeJob(jobName: string) {
    this._jobPools.delete(jobName);
  }

  prepare(phase: K) {
    const descriptors = this._unconstructedJobs.get(phase) ?? [];
    for (const d of descriptors) {
      // registerJob checked the static arguments before erasing the heterogeneous constructors.
      const ctor = d.ctor as new (...args: unknown[]) => AbstractJob<T, K>;
      this.addJob(this._instantiationService.createInstance(ctor, ...d.staticArguments));
    }
    let shouldWait = false;
    this._unconstructedJobs.delete(phase);
    for (const [, job] of this._jobPools) {
      const start = Date.now();
      job.prepare(phase);
      this._costRecorder.record(job.name, phase as number | string, Date.now() - start);

      if (job.shouldWait(phase)) {
        shouldWait = true;
      }
    }

    return shouldWait;
  }

  getCost() {
    return this._costRecorder.toString();
  }

  /**
   * 推进到目标阶段，要求目标阶段没有需要等待的任务
   * @param phase 目标阶段
   */
  advanceToPhase(phase: K) {
    for (const [, job] of this._jobPools) {
      if (job.shouldWait(phase)) {
        assertNotHere(`exists job should wait, job name: ${job.name}, phase: ${phase}`);
      }
    }

    this._currentPhase = phase;
  }

  async wait(phase: K) {
    const jobPromises: Promise<void>[] = [];
    for (const [, job] of this._jobPools) {
      if (!job.shouldWait(phase)) {
        continue;
      }
      jobPromises.push(
        (() => {
          const start = Date.now();
          return job.wait(phase).then(() => {
            this._costRecorder.record(job.name, phase as number | string, Date.now() - start);
          });
        })(),
      );
    }

    await Promise.all(jobPromises);
    this._currentPhase = phase;
  }
}
