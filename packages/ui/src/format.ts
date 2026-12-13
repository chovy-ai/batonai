import { i18n } from '@batonai/bedrock/i18n';
import { getTimestampFormat } from './preferences/ui-preferences';

export const EMPTY_VALUE = '—';

export type DateInput = Date | number | string;

export interface DateRange {
  from: Date | undefined;
  to?: Date | undefined;
}

export interface DateFormatOptions {
  now?: Date;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const numberFormatter = new Intl.NumberFormat('en-US');
const percentFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const enMonthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const enFullDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function isEnglish(): boolean {
  return i18n.getLocale() === 'en-US';
}

export function toValidDate(value: DateInput | null | undefined): Date | null {
  if (value == null || value === '') {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

function formatMonthDay(date: Date, includeYear: boolean): string {
  if (isEnglish()) {
    return includeYear ? enFullDate.format(date) : enMonthDay.format(date);
  }
  const monthDay = `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  return includeYear ? `${date.getFullYear()} 年 ${monthDay}` : monthDay;
}

function startOfDayTime(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function calendarDayDiff(from: Date, to: Date): number {
  return Math.round((startOfDayTime(to) - startOfDayTime(from)) / DAY_MS);
}

/** Formats an absolute calendar date according to the active locale. */
export function formatCalendarDate(value: DateInput | null | undefined): string {
  const date = toValidDate(value);
  return date ? formatMonthDay(date, true) : EMPTY_VALUE;
}

function formatHoursMinutes(date: Date, includeSeconds: boolean): string {
  const format = getTimestampFormat();
  if (format === '12-hour') {
    const rawHour = date.getHours();
    const period = isEnglish() ? (rawHour >= 12 ? 'PM' : 'AM') : rawHour >= 12 ? '下午' : '上午';
    const hour12 = rawHour % 12 || 12;
    const base = includeSeconds
      ? `${hour12}:${padTwo(date.getMinutes())}:${padTwo(date.getSeconds())}`
      : `${hour12}:${padTwo(date.getMinutes())}`;
    return isEnglish() ? `${base} ${period}` : `${period} ${base}`;
  }
  return includeSeconds
    ? `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}:${padTwo(date.getSeconds())}`
    : `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
}

/** Formats full date and time for tooltips according to the active locale. */
export function formatFullDateTime(value: DateInput | null | undefined): string {
  const date = toValidDate(value);
  if (!date) {
    return EMPTY_VALUE;
  }
  return `${formatMonthDay(date, true)} ${formatHoursMinutes(date, true)}`;
}

/** Stable local time for message footers; full dates remain available in their tooltip. */
export function formatClockTime(value: DateInput | null | undefined): string {
  const date = toValidDate(value);
  return date ? formatHoursMinutes(date, false) : EMPTY_VALUE;
}

function formatPastRelativeTime(date: Date, now: Date, diffMs: number, en: boolean): string | null {
  if (diffMs < MINUTE_MS) {
    return en ? 'Just now' : '刚刚';
  }
  if (diffMs < HOUR_MS) {
    const minutes = Math.floor(diffMs / MINUTE_MS);
    return en ? `${minutes}m ago` : `${minutes} 分钟前`;
  }
  const dayDiff = calendarDayDiff(date, now);
  if (dayDiff === 0) {
    const hours = Math.floor(diffMs / HOUR_MS);
    return en ? `${hours}h ago` : `${hours} 小时前`;
  }
  if (dayDiff === 1) {
    const hm = `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
    return en ? `Yesterday ${hm}` : `昨天 ${hm}`;
  }
  if (dayDiff < 7) {
    return en ? `${dayDiff}d ago` : `${dayDiff} 天前`;
  }
  return null;
}

/** Formats relative time within 7 days, or short date (with year when crossing years). */
export function formatRelativeTime(
  value: DateInput | null | undefined,
  options?: DateFormatOptions,
): string {
  const date = toValidDate(value);
  if (!date) {
    return EMPTY_VALUE;
  }
  const now = options?.now ?? new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs >= 0) {
    const relative = formatPastRelativeTime(date, now, diffMs, isEnglish());
    if (relative) {
      return relative;
    }
  }
  return formatMonthDay(date, date.getFullYear() !== now.getFullYear());
}

/** Formats a date range according to the active locale, including year when outside current year. */
export function formatDateRange(
  range: DateRange | null | undefined,
  options?: DateFormatOptions,
): string {
  const from = toValidDate(range?.from);
  if (!from) {
    return EMPTY_VALUE;
  }
  const now = options?.now ?? new Date();
  const to = toValidDate(range?.to);
  if (!to || calendarDayDiff(from, to) === 0) {
    return formatMonthDay(from, from.getFullYear() !== now.getFullYear());
  }
  const includeYear =
    from.getFullYear() !== to.getFullYear() || from.getFullYear() !== now.getFullYear();
  return `${formatMonthDay(from, includeYear)} – ${formatMonthDay(to, includeYear)}`;
}

function durationParts(totalSeconds: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

function formatDurationUnit(value: number, unit: 'd' | 'h' | 'm' | 's', en: boolean): string {
  if (en) {
    return `${value}${unit}`;
  }
  const zhUnits = { d: '天', h: '小时', m: '分', s: '秒' } as const;
  return `${value} ${zhUnits[unit]}`;
}

function formatUnitPair(
  primary: number,
  primaryUnit: 'd' | 'h' | 'm',
  secondary: number,
  secondaryUnit: 'h' | 'm' | 's',
  en: boolean,
): string {
  const first = formatDurationUnit(primary, primaryUnit, en);
  if (secondary <= 0) {
    return first;
  }
  return `${first} ${formatDurationUnit(secondary, secondaryUnit, en)}`;
}

/** Formats duration in milliseconds keeping at most two locale-appropriate time units. */
export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) {
    return EMPTY_VALUE;
  }
  const en = isEnglish();
  if (ms === 0) {
    return en ? '0s' : '0 秒';
  }
  if (ms < 1000) {
    return en ? '< 1s' : '< 1 秒';
  }
  const { days, hours, minutes, seconds } = durationParts(Math.floor(ms / 1000));
  if (days > 0) {
    return formatUnitPair(days, 'd', hours, 'h', en);
  }
  if (hours > 0) {
    return formatUnitPair(hours, 'h', minutes, 'm', en);
  }
  if (minutes > 0) {
    return formatUnitPair(minutes, 'm', seconds, 's', en);
  }
  return formatDurationUnit(seconds, 's', en);
}

/** Formats full-precision duration for tooltips when lower units are omitted. */
export function formatExactDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) {
    return EMPTY_VALUE;
  }
  const en = isEnglish();
  if (ms === 0) {
    return en ? '0s' : '0 秒';
  }
  if (ms < 1000) {
    const wholeMs = Math.round(ms);
    return en ? `${wholeMs}ms` : `${wholeMs} 毫秒`;
  }
  const { days, hours, minutes, seconds } = durationParts(Math.floor(ms / 1000));
  const parts: string[] = [];
  if (days > 0) {
    parts.push(en ? `${days}d` : `${days} 天`);
  }
  if (hours > 0) {
    parts.push(en ? `${hours}h` : `${hours} 小时`);
  }
  if (minutes > 0) {
    parts.push(en ? `${minutes}m` : `${minutes} 分`);
  }
  if (seconds > 0) {
    parts.push(en ? `${seconds}s` : `${seconds} 秒`);
  }
  return parts.join(' ');
}

/** Formats a number with comma thousands separators. Returns "—" for nullish or non-finite input. */
export function formatNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) {
    return EMPTY_VALUE;
  }
  return numberFormatter.format(value);
}

const compactUnits = [
  { threshold: 1_000_000_000, suffix: 'B' },
  { threshold: 1_000_000, suffix: 'M' },
  { threshold: 1_000, suffix: 'k' },
] as const;

/** Abbreviates counts strictly greater than 999 (e.g. 1200 -> "1.2k", 1000 -> "1k"). */
export function formatCompactNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) {
    return EMPTY_VALUE;
  }
  const abs = Math.abs(value);
  if (abs <= 999) {
    return numberFormatter.format(value);
  }
  const sign = value < 0 ? '-' : '';
  for (let i = 0; i < compactUnits.length; i++) {
    const unit = compactUnits[i];
    if (unit && abs >= unit.threshold) {
      const scaled = Number((abs / unit.threshold).toFixed(1));
      const larger = compactUnits[i - 1];
      if (scaled >= 1000 && larger) {
        return `${sign}1${larger.suffix}`;
      }
      return `${sign}${scaled}${unit.suffix}`;
    }
  }
  return numberFormatter.format(value);
}

/** Formats a ratio (0..1) as a percentage with at most one decimal place (0.125 -> "12.5%"). */
export function formatPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) {
    return EMPTY_VALUE;
  }
  return `${percentFormatter.format(value * 100)}%`;
}

/** Display metadata in provider option labels without changing the value sent back. */
export function formatQuestionChoice(label: string): { label: string; recommended: boolean } {
  const suffix = /\s*[（(](?:recommended|推荐)[)）]\s*$/i;
  return { label: label.replace(suffix, ''), recommended: suffix.test(label) };
}
