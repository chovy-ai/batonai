import { memo, type ReactNode } from 'react';
import {
  type DateInput,
  formatClockTime,
  formatFullDateTime,
  formatRelativeTime,
  toValidDate,
} from '../../format';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { CopyButton } from '../copy-button/copy-button';
import { Tooltip } from '../tooltip/tooltip';

export interface ConversationMessageActionsProps {
  copyText?: string;
  copyLabel?: string;
  timestamp?: DateInput;
  timestampLabel?: string;
  align?: 'start' | 'end';
  meta?: ReactNode;
  children?: ReactNode;
}

export const ConversationMessageActions = memo(function ConversationMessageActions({
  copyText,
  copyLabel,
  timestamp,
  timestampLabel,
  align = 'start',
  meta,
  children,
}: ConversationMessageActionsProps) {
  const t = useTranslator(uiMessages);
  const date = toValidDate(timestamp);
  return (
    <div
      data-slot="conversation-message-footer"
      className={cn(
        'flex min-h-5 items-center font-mono text-caption text-muted-foreground group-focus-within/message:opacity-100 group-hover/message:opacity-100 motion-safe:transition-opacity',
        align === 'end' ? 'justify-end gap-1.5 [@media(hover:hover)]:opacity-0' : 'mt-4.5 gap-4',
      )}
    >
      {(copyText || children) && (
        <div
          className={cn(
            'flex items-center gap-4 font-sans [&_button]:h-5 [&_button]:px-0 [&_svg]:size-3.5 [&_button]:text-stream-action [&_button]:font-normal [&_button]:text-muted-foreground [&_button>span]:-translate-y-[1.2px]',
            align === 'end' ? '[&_button]:w-5' : '[&_button]:w-auto [&_button]:gap-1.5',
          )}
        >
          {copyText && (
            <CopyButton
              value={copyText}
              label={copyLabel}
              text={align === 'start' ? t('copy') : undefined}
            />
          )}
          {children}
        </div>
      )}
      {date && (
        <Tooltip content={formatFullDateTime(date)}>
          <time dateTime={date.toISOString()} className="-order-1 tabular-nums whitespace-nowrap">
            {timestampLabel ?? (align === 'end' ? formatClockTime(date) : formatRelativeTime(date))}
          </time>
        </Tooltip>
      )}
      {meta && <span className="ms-auto text-faint-foreground">{meta}</span>}
    </div>
  );
});
