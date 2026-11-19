import type { Matcher } from 'react-day-picker';
import type { DateRange } from '../../format';

export interface DateRangePreset {
  label: string;
  range: DateRange;
}

function isSameCalendarDay(a: Date | undefined, b: Date | undefined): boolean {
  if (!a || !b) {
    return a === b;
  }
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isMatchingRange(a: DateRange | undefined, b: DateRange): boolean {
  return isSameCalendarDay(a?.from, b.from) && isSameCalendarDay(a?.to, b.to);
}

export function buildDisabledMatchers(
  minDate?: Date,
  maxDate?: Date,
  isDateDisabled?: (date: Date) => boolean,
): Matcher[] | undefined {
  const matchers: Matcher[] = [];
  if (minDate) {
    matchers.push({ before: minDate });
  }
  if (maxDate) {
    matchers.push({ after: maxDate });
  }
  if (isDateDisabled) {
    matchers.push(isDateDisabled);
  }
  return matchers.length > 0 ? matchers : undefined;
}
