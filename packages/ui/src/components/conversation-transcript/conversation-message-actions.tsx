import { memo, type ReactNode } from 'react';
import { type DateInput, formatDateRange, formatFullDateTime, toValidDate } from '../../format';
import { useLocale } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { CopyButton } from '../copy-button/copy-button';
import { Tooltip } from '../tooltip/tooltip';

const weekdayFormatters = new Map<string, Intl.DateTimeFormat>();
const clockFormatters = new Map<string, Intl.DateTimeFormat>();

function getWeekdayFormatter(locale: string): Intl.DateTimeFormat {
  let formatter = weekdayFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { weekday: 'long' });
    weekdayFormatters.set(locale, formatter);
  }
  return formatter;
}

function getClockFormatter(locale: string): Intl.DateTimeFormat {
  let formatter = clockFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    clockFormatters.set(locale, formatter);
  }
  return formatter;
}

function messageTime(date: Date, now: Date, locale: string) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - ((now.getDay() + 6) % 7));
  const nextMonday = new Date(monday);
  nextMonday.setDate(monday.getDate() + 7);
  const calendar =
    date >= monday && date < nextMonday
      ? getWeekdayFormatter(locale).format(date)
      : formatDateRange({ from: date }, { now });
  return `${calendar} ${getClockFormatter(locale).format(date)}`;
}

export interface ConversationMessageActionsProps {
  copyText?: string;
  copyLabel?: string;
  timestamp?: DateInput;
  align?: 'start' | 'end';
  children?: ReactNode;
}

export const ConversationMessageActions = memo(function ConversationMessageActions({
  copyText,
  copyLabel,
  timestamp,
  align = 'start',
  children,
}: ConversationMessageActionsProps) {
  const locale = useLocale();
  const date = toValidDate(timestamp);
  return (
    <div
      data-slot="conversation-message-footer"
      className={cn(
        'flex min-h-5 items-center gap-1.5 font-mono text-micro text-muted-foreground group-focus-within/message:opacity-100 group-hover/message:opacity-100 motion-safe:transition-opacity [@media(hover:hover)]:opacity-0',
        align === 'end' && 'justify-end',
      )}
    >
      {date && (
        <Tooltip content={formatFullDateTime(date)}>
          <time dateTime={date.toISOString()} className="tabular-nums whitespace-nowrap">
            {messageTime(date, new Date(), locale)}
          </time>
        </Tooltip>
      )}
      {(copyText || children) && (
        <div className="flex items-center">
          {copyText && <CopyButton value={copyText} label={copyLabel} />}
          {children}
        </div>
      )}
    </div>
  );
});
