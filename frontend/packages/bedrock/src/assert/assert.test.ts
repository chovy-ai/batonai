/* eslint-disable @typescript-eslint/naming-convention */
/* eslint-disable @typescript-eslint/no-unused-vars */
import { assert, assertNever, assertNotHere, assertNotNil } from './assert';

describe('assert', () => {
  it('assert', () => {
    expect(() => {
      assert(false);
    }).toThrow('assert(#expr is false)');

    expect(() => {
      assert(true);
    }).not.toThrowError();

    expect(() => {
      const bool = true as boolean;
      assert(bool);
      // assert 可以自动去掉 false
      const _true: true = bool;
      const str = 'hello' as string | undefined;
      assert(str);
      // assert 可以自动去掉 undefined
      const _str: string = str;
    }).not.toThrowError();
  });

  it('assertNotHere', () => {
    expect(() => {
      assertNotHere();
      // The assertion throws before this line is reached.
      const _a = 1;
    }).toThrow('assert(unreachable code flow)');
  });

  it('assertNotNil', () => {
    expect(() => {
      assertNotNil(undefined);
    }).toThrow('assert(#val is nil)');

    expect(() => {
      assertNotNil(null);
    }).toThrow('assert(#val is nil)');

    expect(() => {
      assertNotNil({});
    }).not.toThrowError();

    expect(() => {
      const nullableString = '' as string | undefined;
      assertNotNil(nullableString);
      const _str: string = nullableString;
    }).not.toThrowError();
  });

  it('assertNever', () => {
    enum ErrorCode {
      A,
      B,
      C,
    }

    const errorCode = ErrorCode.A as ErrorCode;
    const _handler1: () => 1 = () => {
      switch (errorCode) {
        case ErrorCode.A:
        case ErrorCode.B:
          return 1;
        default:
          // @ts-expect-error switch case 没有覆盖所有的 case，应该报错
          assertNever(errorCode);
      }
    };

    const _handler2: () => 1 = () => {
      switch (errorCode) {
        case ErrorCode.A:
        case ErrorCode.B:
        case ErrorCode.C:
          return 1;
        default:
          // 已覆盖全部 case
          assertNever(errorCode);
      }
    };
  });
});
