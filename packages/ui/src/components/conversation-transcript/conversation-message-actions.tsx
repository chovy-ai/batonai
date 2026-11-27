import { memo, type ReactNode } from 'react';
import { type DateInput, formatFullDateTime, formatRelativeTime, toValidDate } from '../../format';
import { useLocale } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { CopyButton } from '../copy-button/copy-button';
import { Tooltip } from '../tooltip/tooltip';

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
  useLocale();
  const date = toValidDate(timestamp);
  return (
    <div
      data-slot="conversation-message-footer"
      className={cn(
        'flex min-h-5 items-center gap-1.5 font-mono text-micro text-muted-foreground group-focus-within/message:opacity-100 group-hover/message:opacity-100 motion-safe:transition-opacity',
        align === 'end' && 'justify-end [@media(hover:hover)]:opacity-0',
      )}
    >
      {(copyText || children) && (
        <div className="flex items-center">
          {copyText && <CopyButton value={copyText} label={copyLabel} />}
          {children}
        </div>
      )}
      {date && (
        <Tooltip content={formatFullDateTime(date)}>
          <time dateTime={date.toISOString()} className="tabular-nums whitespace-nowrap">
            {formatRelativeTime(date)}
          </time>
        </Tooltip>
      )}
    </div>
  );
});
