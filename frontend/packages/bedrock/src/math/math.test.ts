import { requireNonNil } from '../assert';
import { toFixedDecimal } from './math';

describe('Math', () => {
  it('toFixedDecimal', () => {
    expect(toFixedDecimal(0.6 * 3, 1)).toEqual(1.8);

    // 整数没问题
    expect(toFixedDecimal(1 * 3, 1)).toEqual(3);

    // 负数没问题
    expect(toFixedDecimal(-0.6 * 3, 1)).toEqual(-1.8);

    expect(toFixedDecimal(1.44, 1)).toEqual(1.4);
    expect(toFixedDecimal(1.45, 1)).toEqual(1.5);

    // js直接计算2.333 * 9.452结果为22.051516000000003
    expect(toFixedDecimal(2.333 * 9.452, 3)).toEqual(22.052);

    // 外部用例
    const arr = [
      0.01, 0.0149, 0.015, 0.016, 0.017, 0.019, 0.026, 0.029, 0.02111, 0.078, 0.0711, 0.0701, 0.1,
      0.11, 0.145, 0.149, 0.15, 0.151, 0.155, 0.159, 1.001, 1.004, 1.005, 1.006, 1.009, 1.105,
      1.104, 1.109, 1.6, 1.0, 1.423, 1.531, 1.555, 1.504, 1.506, 1.669, 1.998, 998, 996, 910, 1, 12,
      33, 151, 99999, 333.01232, 333.09139, 333.93153, 148.898342, 231.09002, 231.000002329, 21.98,
      67.473, 33.234, 12.982, 12.238, 896.023, 99999.99999,
    ];
    const res = [
      0.01, 0.01, 0.02, 0.02, 0.02, 0.02, 0.03, 0.03, 0.02, 0.08, 0.07, 0.07, 0.1, 0.11, 0.15, 0.15,
      0.15, 0.15, 0.16, 0.16, 1, 1, 1.01, 1.01, 1.01, 1.11, 1.1, 1.11, 1.6, 1, 1.42, 1.53, 1.56,
      1.5, 1.51, 1.67, 2, 998, 996, 910, 1, 12, 33, 151, 99999, 333.01, 333.09, 333.93, 148.9,
      231.09, 231, 21.98, 67.47, 33.23, 12.98, 12.24, 896.02, 100000,
    ];
    for (let i = 0; i < arr.length; i++) {
      expect(toFixedDecimal(requireNonNil(arr[i]), 2)).toEqual(requireNonNil(res[i]));
    }
    for (let i = 0; i < arr.length; i++) {
      expect(toFixedDecimal(-1 * requireNonNil(arr[i]), 2)).toEqual(-1 * requireNonNil(res[i]));
    }
  });
});
