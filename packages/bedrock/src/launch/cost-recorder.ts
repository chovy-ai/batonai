import { Logger } from '../_internal/logger';

export type StartupCost = Readonly<Record<string, Readonly<Record<string, number>>>>;

export class CostRecorder {
  private readonly jobs = new Map<string, Map<string, number>>();

  start(): number {
    return performance.now();
  }

  record(job: string, phase: string, started: number): void {
    const phases = this.jobs.get(job) ?? new Map();
    phases.set(phase, performance.now() - started);
    this.jobs.set(job, phases);
  }

  snapshot(): StartupCost {
    return Object.fromEntries(
      [...this.jobs].map(([job, phases]) => [job, Object.fromEntries(phases)]),
    );
  }
}

/** Prints completed job timings for development diagnostics. */
export function logStartupCost(cost: StartupCost): void {
  Logger.info('Renderer startup timings (ms)', cost);
}
