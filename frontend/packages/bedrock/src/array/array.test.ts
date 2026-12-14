import { trimEnd, trimStart } from './array';

describe('trimStart', () => {
  it('trimStart', () => {
    expect(trimStart([], () => true)).toEqual([]);

    expect(trimStart([1, 2], () => true)).toEqual([]);

    expect(trimStart([1, 2], (x) => x === 1)).toEqual([2]);

    expect(trimStart([1, 2], (x) => x === 2)).toEqual([1, 2]);

    expect(trimStart([1, 2], (x) => x === 3)).toEqual([1, 2]);

    expect(trimStart([1, 1, 2], (x) => x === 1)).toEqual([2]);

    expect(trimStart([1, 1, 1], (x) => x === 1)).toEqual([]);
  });

  it('trimEnd', () => {
    expect(trimEnd([], () => true)).toEqual([]);

    expect(trimEnd([2, 1], () => true)).toEqual([]);

    expect(trimEnd([2, 1], (x) => x === 1)).toEqual([2]);

    expect(trimEnd([2, 1], (x) => x === 2)).toEqual([2, 1]);

    expect(trimEnd([2, 1], (x) => x === 3)).toEqual([2, 1]);

    expect(trimEnd([2, 1, 1], (x) => x === 1)).toEqual([2]);

    expect(trimEnd([1, 1, 1], (x) => x === 1)).toEqual([]);
  });
});
