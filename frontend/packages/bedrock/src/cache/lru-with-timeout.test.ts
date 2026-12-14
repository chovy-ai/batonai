import { requireNonNil } from '../assert';
import { LRUCacheWithTimeout } from './lru-with-timeout';

class Foo {
  constructor(public readonly value: string) {}
}

// LRU基本能力依然保留
describe('LRU Base', () => {
  let cache: LRUCacheWithTimeout<Foo>;

  beforeEach(() => {
    // 创建一个容量为5的缓存实例
    cache = new LRUCacheWithTimeout<Foo>(5, 100);

    // 向缓存中添加一些初始数据供测试使用
    cache.put('1', new Foo('apple'));
    cache.put('2', new Foo('banana'));
    cache.put('3', new Foo('orange'));
  });

  it('should return the value when getting an existing key', () => {
    const result = cache.get('2');
    expect(result).not.toBeUndefined();
    expect(requireNonNil(result).value).toBe('banana');
  });

  it('should return undefined when getting a non-existing key', () => {
    const result = cache.get('4');
    expect(result).toBeUndefined();
  });

  it('should update the value when putting an existing key', () => {
    cache.put('2', new Foo('grapefruit'));
    const result = cache.get('2');
    expect(result).not.toBeUndefined();
    expect(requireNonNil(result).value).toBe('grapefruit');
  });

  it('should add the key-value pair to the cache when putting a new key', () => {
    cache.put('4', new Foo('kiwi'));
    const result = cache.get('4');
    expect(result).not.toBeUndefined();
    expect(requireNonNil(result).value).toBe('kiwi');
  });

  it('should remove the least recently used item when the cache is full and a new item is added', () => {
    cache.put('4', new Foo('kiwi'));
    cache.put('5', new Foo('pear'));
    cache.put('6', new Foo('mango'));
    // 检查最早添加的项是否被移除
    const result1 = cache.get('1');
    const result2 = cache.get('2');
    expect(result1).toBeUndefined();
    expect(result2).not.toBeUndefined();
    expect(requireNonNil(result2).value).toBe('banana');
  });
});

// 判断超时逻辑
describe('Timeout', () => {
  beforeAll(() => {
    vi.useFakeTimers();
  });

  it('timeout', () => {
    const now = Date.now();
    const cache = new LRUCacheWithTimeout<Foo>(5, 200);
    cache.put('1', new Foo('capcut'));
    const result1 = cache.get('1');
    expect(result1).not.toBeUndefined();

    vi.spyOn(Date, 'now').mockImplementationOnce(() => {
      return now + 100;
    });
    vi.advanceTimersByTime(100);

    const result2 = cache.get('1');
    expect(result2).not.toBeUndefined();

    vi.spyOn(Date, 'now').mockImplementationOnce(() => {
      return now + 300;
    });
    vi.advanceTimersByTime(300);

    const result3 = cache.get('1');
    expect(result3).toBeUndefined();
  });
});
