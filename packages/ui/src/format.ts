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
  const monthDay = `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  return includeYear ? `${date.getFullYear()} 年 ${monthDay}` : monthDay;
}

function startOfDayTime(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function calendarDayDiff(from: Date, to: Date): number {
  return Math.round((startOfDayTime(to) - startOfDayTime(from)) / DAY_MS);
}

/** Formats an absolute calendar date: "2026 年 11 月 19 日". */
export function formatCalendarDate(value: DateInput | null | undefined): string {
  const date = toValidDate(value);
  return date ? formatMonthDay(date, true) : EMPTY_VALUE;
}

/** Formats full date and time for tooltips: "2026 年 11 月 19 日 14:20:35". */
export function formatFullDateTime(value: DateInput | null | undefined): string {
  const date = toValidDate(value);
  if (!date) {
    return EMPTY_VALUE;
  }
  const time = `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}:${padTwo(date.getSeconds())}`;
  return `${formatMonthDay(date, true)} ${time}`;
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
    if (diffMs < MINUTE_MS) {
      return '刚刚';
    }
    if (diffMs < HOUR_MS) {
      return `${Math.floor(diffMs / MINUTE_MS)} 分钟前`;
    }
    const dayDiff = calendarDayDiff(date, now);
    if (dayDiff === 0) {
      return `${Math.floor(diffMs / HOUR_MS)} 小时前`;
    }
    if (dayDiff === 1) {
      return `昨天 ${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
    }
    if (dayDiff < 7) {
      return `${dayDiff} 天前`;
    }
  }
  return formatMonthDay(date, date.getFullYear() !== now.getFullYear());
}

/** Formats a date range as "11 月 18 日 – 11 月 20 日", including year when outside current year. */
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

/** Formats duration in milliseconds keeping at most two Chinese time units. */
export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) {
    return EMPTY_VALUE;
  }
  if (ms === 0) {
    return '0 秒';
  }
  if (ms < 1000) {
    return '< 1 秒';
  }
  const { days, hours, minutes, seconds } = durationParts(Math.floor(ms / 1000));
  if (days > 0) {
    return hours > 0 ? `${days} 天 ${hours} 小时` : `${days} 天`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours} 小时 ${minutes} 分` : `${hours} 小时`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分`;
  }
  return `${seconds} 秒`;
}

/** Formats full-precision duration for tooltips when lower units are omitted. */
export function formatExactDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) {
    return EMPTY_VALUE;
  }
  if (ms === 0) {
    return '0 秒';
  }
  if (ms < 1000) {
    return `${Math.round(ms)} 毫秒`;
  }
  const { days, hours, minutes, seconds } = durationParts(Math.floor(ms / 1000));
  const parts: string[] = [];
  if (days > 0) {
    parts.push(`${days} 天`);
  }
  if (hours > 0) {
    parts.push(`${hours} 小时`);
  }
  if (minutes > 0) {
    parts.push(`${minutes} 分`);
  }
  if (seconds > 0) {
    parts.push(`${seconds} 秒`);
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
