import { Barrier } from '@batonai/bedrock/async';
import { AbstractJob } from '@batonai/bedrock/launch';
import type { LifecyclePhase } from '../lifecycle/contract/lifecycle.interface';

/** Base for startup orchestration. Waits for work registered in the current phase. */
export abstract class LifecycleJob extends AbstractJob<LifecyclePhase> {
  protected waitFor(phase: LifecyclePhase, work: Promise<unknown>): void {
    const barrier = new Barrier();
    void work.then(
      () => barrier.open(),
      (error: unknown) => barrier.reject(error),
    );
    this._setBarrier(phase, barrier);
  }
}
