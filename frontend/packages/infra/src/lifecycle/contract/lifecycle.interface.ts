import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { Event } from '@batonai/bedrock/event';
import type { StartupCost } from '@batonai/bedrock/launch';
import type { LifecycleJob } from '../../lifecycle-job/lifecycle-job';

export const LifecyclePhase = {
  Starting: 100,
  Ready: 200,
  Render: 250,
  Restored: 300,
  Eventually: 400,
} as const;

export type LifecyclePhase = (typeof LifecyclePhase)[keyof typeof LifecyclePhase];

export type LifecycleState =
  | { readonly status: 'starting'; readonly phase: LifecyclePhase | undefined }
  | { readonly status: 'running'; readonly phase: LifecyclePhase }
  | {
      readonly status: 'failed';
      readonly phase: LifecyclePhase;
      readonly job: string;
      readonly error: Error;
    };

export type JobContribution = readonly [LifecyclePhase, new (...args: never[]) => LifecycleJob];

/** Starts renderer services by phase, reports unrecoverable failures and owns registered jobs. */
export interface ILifecycleService extends BrandedService {
  readonly state: LifecycleState;
  readonly onDidChangeState: Event<[LifecycleState]>;
  readonly cost: StartupCost;
  /** Resolves after the phase completes, or rejects on failure or disposal. */
  when(phase: LifecyclePhase): Promise<void>;
  /** Registers static contributions before boot. */
  registerJobs(jobs: readonly JobContribution[]): void;
  /** Adds an owned job and replays completed phases. Dispose the handle to remove it. */
  addJob(job: LifecycleJob): IDisposable;
  /** Starts all phases once, including the idle phase. Job failures are reported in state. */
  boot(): Promise<void>;
}

export const ILifecycleService = createServiceId<ILifecycleService>()('lifecycleService');
