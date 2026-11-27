import { i18n } from '@batonai/bedrock/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { formatResetTime } from './composer-usage-utils';

afterEach(() => i18n.setLocale('zh-CN'));
describe('quota reset labels', () => {
  const now = new Date(2026, 10, 27, 16).getTime();
  it('shows a short future window as remaining hours and minutes', () => {
    i18n.setLocale('en-US');
    expect(formatResetTime(new Date(now + 134 * 60_000), 'en-US', now)).toBe('in 2h 14m');
    expect(formatResetTime(new Date(now + 10_000), 'en-US', now)).toBe('in 1m');
  });
  it('shows the weekday and clock for the next weekly reset', () => {
    i18n.setLocale('en-US');
    expect(formatResetTime(new Date(2026, 11, 3, 18), 'en-US', now)).toBe('Thu 18:00');
  });
  it('keeps an absolute date for stale usage and localizes short windows', () => {
    expect(formatResetTime(new Date(2026, 10, 25, 11, 35), 'zh-CN', now)).toBe('11月25日 11:35');
    expect(formatResetTime(new Date(now + 134 * 60_000), 'zh-CN', now)).toBe('2 小时 14 分后');
  });
});
