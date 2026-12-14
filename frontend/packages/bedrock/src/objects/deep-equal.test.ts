import { deepEqual } from './deep-equal';

describe('deep-equal', () => {
  it('deep-equal', () => {
    expect(deepEqual(null, null)).toBeTruthy();
    expect(deepEqual(undefined, undefined)).toBeTruthy();
    expect(deepEqual(1234, 1234)).toBeTruthy();
    expect(deepEqual('', '')).toBeTruthy();
    expect(deepEqual('1234', '1234')).toBeTruthy();
    expect(deepEqual([], [])).toBeTruthy();
    expect(
      deepEqual(
        [
          [1, 2, 3],
          [4, 5, 6],
        ],
        [
          [1, 2, 3],
          [4, 5, 6],
        ],
      ),
    ).toBeTruthy();
    expect(deepEqual({}, {})).toBeTruthy();
    expect(deepEqual({ a: 1, b: '123' }, { a: 1, b: '123' })).toBeTruthy();
    expect(deepEqual({ a: { b: 1, c: 2 }, b: 3 }, { a: { b: 1, c: 2 }, b: 3 })).toBeTruthy();

    expect(deepEqual(null, undefined)).toBeFalsy();
    expect(deepEqual(null, '')).toBeFalsy();
    expect(deepEqual(null, [])).toBeFalsy();
    expect(deepEqual(null, {})).toBeFalsy();
    expect(deepEqual(null, 0)).toBeFalsy();
    expect(deepEqual(undefined, '')).toBeFalsy();
    expect(deepEqual(undefined, [])).toBeFalsy();
    expect(deepEqual(undefined, {})).toBeFalsy();
    expect(deepEqual(undefined, 0)).toBeFalsy();
    expect(deepEqual('', [])).toBeFalsy();
    expect(deepEqual('', {})).toBeFalsy();
    expect(deepEqual('', 0)).toBeFalsy();
    expect(deepEqual([], {})).toBeFalsy();
    expect(deepEqual([], 0)).toBeFalsy();
    expect(deepEqual('1234', 1234)).toBeFalsy();
    expect(
      deepEqual(
        [
          [1, 2, 3],
          [4, 5, 6],
        ],
        [
          [1, 2, 3],
          [4, 5, 6000],
        ],
      ),
    ).toBeFalsy();
    expect(deepEqual({ a: { b: 1, c: 2 }, b: 3 }, { b: 3, a: { b: 9, c: 2 } })).toBeFalsy();

    // 判断一下循环引用
    const a1: { b?: unknown } = {};
    // b1存在循环引用
    const b1 = { a: a1, b: 1 };
    a1.b = b1;

    // b2没有循环引用
    const b2 = { a: {}, b: 1 };
    expect(deepEqual(b1, b2)).toBeFalsy();
    expect(deepEqual(b2, b1)).toBeFalsy();

    const a3: { b?: unknown } = {};
    const b3 = { a: a3, b: 1 };
    a3.b = b3;
    expect(() => {
      deepEqual(b3, b1);
    }).toThrow();
    expect(() => {
      deepEqual(b1, b3);
    }).toThrow();

    const a4 = { a: 111 };
    // b4出现key指向同一个地址，但是并没有成为环，不会error
    const b4 = { a: a4, aa: a4 };
    expect(() => {
      deepEqual(b4, { a: { a: 111 }, aa: {} });
    }).not.toThrow();
    expect(deepEqual(b4, { a: { a: 111 }, aa: {} })).toBeFalsy();
    expect(deepEqual(b4, { a: { a: 111 }, aa: { a: 111 } })).toBeTruthy();
  });
});
