import { requireNonNil } from '../assert';
import type { Barrier } from '../async';
import { Disposable } from '../dispose';

export abstract class AbstractJob<T, K extends T = T> extends Disposable {
  protected abstract _name: string;
  private readonly barriers: Map<K, Barrier[]> = new Map();

  get name() {
    return this._name;
  }

  shouldWait(phase: K) {
    const barriers = this.barriers.get(phase);
    if (!barriers?.length) {
      return false;
    }
    return true;
  }

  wait(phase: K): Promise<void> {
    try {
      const barriers = this.barriers.get(phase);
      if (!barriers?.length) {
        return Promise.resolve();
      }
      return Promise.all(barriers.map((barrier) => barrier.wait())).then(() => undefined);
    } finally {
      // 执行之后就清空，确保失败或cancel态时可以重复 prepare.
      this.barriers.delete(phase);
    }
  }

  prepare(phase: K) {
    this._executePhase(phase);
  }

  protected _setBarrier(phase: K, barrier: Barrier) {
    if (!this.barriers.has(phase)) {
      this.barriers.set(phase, []);
    }
    const barriers = requireNonNil(this.barriers.get(phase));
    barriers.push(barrier);
  }

  protected abstract _executePhase(phase: K): void;
}
