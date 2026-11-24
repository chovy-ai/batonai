import { memo, type ReactNode } from 'react';
import { type DateInput, formatDateRange, formatFullDateTime, toValidDate } from '../../format';
import { cn } from '../../lib/cn';
import { CopyButton } from '../copy-button/copy-button';
import { Tooltip } from '../tooltip/tooltip';

const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' });
const clock = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function messageTime(date: Date, now: Date) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - ((now.getDay() + 6) % 7));
  const nextMonday = new Date(monday);
  nextMonday.setDate(monday.getDate() + 7);
  const calendar =
    date >= monday && date < nextMonday
      ? weekday.format(date)
      : formatDateRange({ from: date }, { now });
  return `${calendar} ${clock.format(date)}`;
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
  const date = toValidDate(timestamp);
  return (
    <div
      data-slot="conversation-message-footer"
      className={cn(
        'flex min-h-6 items-center gap-1.5 text-caption text-muted-foreground group-focus-within/message:opacity-100 group-hover/message:opacity-100 motion-safe:transition-opacity [@media(hover:hover)]:opacity-0',
        align === 'end' && 'justify-end',
      )}
    >
      {date && (
        <Tooltip content={formatFullDateTime(date)}>
          <time dateTime={date.toISOString()} className="tabular-nums whitespace-nowrap">
            {messageTime(date, new Date())}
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
