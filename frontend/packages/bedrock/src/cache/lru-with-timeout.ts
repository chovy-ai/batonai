import { ignoreDispose } from '../dispose';
import { LRUCache } from './lru';

export class LRUCacheWithTimeout<T, K = string> {
  private readonly _updateTime: Map<K, number> = new Map();
  private _timer?: NodeJS.Timeout;
  private readonly _lru: LRUCache<T, K>;

  constructor(
    capacity: number,
    private readonly _timeout: number,
  ) {
    this._lru = new LRUCache(capacity);

    ignoreDispose(
      this._lru.onEvicted((key: K) => {
        this._updateTime.delete(key);
      }),
    );
  }

  get(key: K): T | undefined {
    const result = this._lru.get(key);
    if (result) {
      this._updateTime.set(key, Date.now() + this._timeout);
    }
    return result;
  }

  put(key: K, value: T): void {
    this._startTimer();
    this._updateTime.set(key, Date.now() + this._timeout);
    this._lru.put(key, value);
  }

  remove(key: K): void {
    this._updateTime.delete(key);
    this._lru.remove(key);
  }

  size(): number {
    return this._lru.size();
  }

  clear(): void {
    this._updateTime.clear();
    this._lru.clear();
  }

  dispose(): void {
    this.clear();
    clearTimeout(this._timer);
  }

  private _startTimer() {
    if (this._timer) {
      return;
    }
    this._timer = setTimeout(this._tick, this._timeout);
  }

  private _check() {
    const now = Date.now();
    const shouldRemove: K[] = [];
    for (const [key, time] of this._updateTime) {
      if (time <= now) {
        shouldRemove.push(key);
      }
    }
    for (const key of shouldRemove) {
      this._updateTime.delete(key);
      this._lru.remove(key);
    }
  }

  private readonly _tick = () => {
    this._check();
    if (this._lru.size() === 0) {
      // 不再轮询
      this._timer = undefined;
      return;
    }
    this._timer = setTimeout(this._tick, this._timeout);
  };
}
