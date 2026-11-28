import { describe, expect, it } from 'vitest';
import {
  EMPTY_VALUE,
  formatCalendarDate,
  formatCompactNumber,
  formatDateRange,
  formatDuration,
  formatExactDuration,
  formatFullDateTime,
  formatNumber,
  formatPercent,
  formatQuestionChoice,
  formatRelativeTime,
} from './format';

describe('formatRelativeTime and formatFullDateTime', () => {
  const now = new Date(2026, 10, 19, 15, 0, 0);

  it('formats timestamps within 7 days as relative Chinese expressions', () => {
    expect(formatRelativeTime(new Date(2026, 10, 19, 14, 59, 30), { now })).toBe('刚刚');
    expect(formatRelativeTime(new Date(2026, 10, 19, 14, 55, 0), { now })).toBe('5 分钟前');
    expect(formatRelativeTime(new Date(2026, 10, 19, 12, 0, 0), { now })).toBe('3 小时前');
    expect(formatRelativeTime(new Date(2026, 10, 18, 14, 20, 0), { now })).toBe('昨天 14:20');
    expect(formatRelativeTime(new Date(2026, 10, 16, 9, 0, 0), { now })).toBe('3 天前');
  });

  it('formats older or cross-year dates with month/day and year when needed', () => {
    expect(formatRelativeTime(new Date(2026, 10, 10, 9, 0, 0), { now })).toBe('11 月 10 日');
    expect(formatRelativeTime(new Date(2025, 10, 18, 9, 0, 0), { now })).toBe(
      '2025 年 11 月 18 日',
    );
  });

  it('formats full date-time with seconds and handles empty values', () => {
    expect(formatFullDateTime(new Date(2026, 10, 19, 14, 20, 5))).toBe(
      '2026 年 11 月 19 日 14:20:05',
    );
    expect(formatRelativeTime(null, { now })).toBe(EMPTY_VALUE);
    expect(formatRelativeTime('invalid', { now })).toBe(EMPTY_VALUE);
    expect(formatFullDateTime(undefined)).toBe(EMPTY_VALUE);
  });
});

describe('formatCalendarDate', () => {
  it('keeps the year and spaces between Chinese date units and digits', () => {
    expect(formatCalendarDate(new Date(2026, 10, 24))).toBe('2026 年 11 月 24 日');
    expect(formatCalendarDate('invalid')).toBe(EMPTY_VALUE);
  });
});

describe('formatDateRange', () => {
  const now = new Date(2026, 10, 19);

  it('omits year within current year and keeps full month even within the same month', () => {
    expect(
      formatDateRange({ from: new Date(2026, 10, 18), to: new Date(2026, 10, 20) }, { now }),
    ).toBe('11 月 18 日 – 11 月 20 日');
  });

  it('includes year when crossing years or outside current year', () => {
    expect(
      formatDateRange({ from: new Date(2025, 11, 28), to: new Date(2026, 0, 3) }, { now }),
    ).toBe('2025 年 12 月 28 日 – 2026 年 1 月 3 日');
    expect(
      formatDateRange({ from: new Date(2025, 10, 18), to: new Date(2025, 10, 20) }, { now }),
    ).toBe('2025 年 11 月 18 日 – 2025 年 11 月 20 日');
  });

  it('handles single day, partial range, and empty range', () => {
    expect(formatDateRange({ from: new Date(2026, 10, 18) }, { now })).toBe('11 月 18 日');
    expect(
      formatDateRange({ from: new Date(2026, 10, 18), to: new Date(2026, 10, 18) }, { now }),
    ).toBe('11 月 18 日');
    expect(formatDateRange(undefined, { now })).toBe(EMPTY_VALUE);
  });
});

describe('formatDuration and formatExactDuration', () => {
  it('keeps at most two time units and distinguishes zero from empty', () => {
    expect(formatDuration(0)).toBe('0 秒');
    expect(formatDuration(450)).toBe('< 1 秒');
    expect(formatDuration(12_000)).toBe('12 秒');
    expect(formatDuration(83_000)).toBe('1 分 23 秒');
    expect(formatDuration(7_500_000)).toBe('2 小时 5 分');
    expect(formatDuration(7_530_000)).toBe('2 小时 5 分');
    expect(formatDuration(97_200_000)).toBe('1 天 3 小时');
    expect(formatDuration(null)).toBe(EMPTY_VALUE);
    expect(formatDuration(-10)).toBe(EMPTY_VALUE);
  });

  it('formats exact duration for tooltips', () => {
    expect(formatExactDuration(450)).toBe('450 毫秒');
    expect(formatExactDuration(7_530_000)).toBe('2 小时 5 分 30 秒');
    expect(formatExactDuration(undefined)).toBe(EMPTY_VALUE);
  });
});

describe('number formatters', () => {
  it('formats numbers with thousands separators and preserves zero', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(1234)).toBe('1,234');
    expect(formatNumber(null)).toBe(EMPTY_VALUE);
    expect(formatNumber(Number.NaN)).toBe(EMPTY_VALUE);
  });

  it('abbreviates counts strictly above 999', () => {
    expect(formatCompactNumber(0)).toBe('0');
    expect(formatCompactNumber(999)).toBe('999');
    expect(formatCompactNumber(1000)).toBe('1k');
    expect(formatCompactNumber(1200)).toBe('1.2k');
    expect(formatCompactNumber(999_950)).toBe('1M');
    expect(formatCompactNumber(2_500_000)).toBe('2.5M');
    expect(formatCompactNumber(-1200)).toBe('-1.2k');
    expect(formatCompactNumber(undefined)).toBe(EMPTY_VALUE);
  });

  it('formats ratios as percentages with at most one decimal', () => {
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(0.125)).toBe('12.5%');
    expect(formatPercent(0.1256)).toBe('12.6%');
    expect(formatPercent(1)).toBe('100%');
    expect(formatPercent(null)).toBe(EMPTY_VALUE);
  });
});

it('separates option recommendation metadata from displayed labels', () => {
  expect(formatQuestionChoice('Compact row (Recommended)')).toEqual({
    label: 'Compact row',
    recommended: true,
  });
  expect(formatQuestionChoice('紧凑行（推荐）')).toEqual({ label: '紧凑行', recommended: true });
  expect(formatQuestionChoice('Keep (optional) detail')).toEqual({
    label: 'Keep (optional) detail',
    recommended: false,
  });
});
