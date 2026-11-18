import { Emitter, type Event } from '../event';

/**
 * LRUCache
 * T 是值类型
 * K 是索引类型，默认string
 */
export class LRUCache<T, K = string> {
  protected readonly _cache: Map<K, T> = new Map();
  private _onEvicted?: Emitter<[K, T]>;

  constructor(private readonly _capacity: number) {}

  get onEvicted(): Event<[K, T]> {
    if (!this._onEvicted) {
      this._onEvicted = new Emitter();
    }
    return this._onEvicted.event;
  }

  get(key: K): T | undefined {
    const value = this._cache.get(key);
    if (value) {
      // 将访问过的 key 移到最近使用的位置
      this._cache.delete(key);
      this._cache.set(key, value);
    }
    return value;
  }

  put(key: K, value: T): void {
    if (this._cache.has(key)) {
      // 如果已存在该 key，则将其移动到最近使用的位置
      this._cache.delete(key);
    } else if (this._cache.size >= this._capacity) {
      // 如果已达到容量上限，则删除最久未使用的键值对
      const oldestKey = this._cache.keys().next().value as K;
      const oldestVal = this._onEvicted ? this._cache.get(oldestKey)! : null;
      this._cache.delete(oldestKey);
      this._onEvicted?.fire(oldestKey, oldestVal!);
    }
    this._cache.set(key, value);
  }

  remove(key: K): void {
    const obj = this._cache.get(key);
    if (obj) {
      this._cache.delete(key);
    }
  }

  size(): number {
    return this._cache.size;
  }

  clear(): void {
    this._cache.clear();
  }
}
