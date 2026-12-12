import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Layers } from '../../icons';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';
import { ConversationNotice } from './conversation-notice';

export interface ConversationCompactionDividerProps {
  /** Whether context compaction is currently in progress. */
  inProgress?: boolean;
  /** Optional custom status text overriding the default localized message. */
  label?: string;
  className?: string;
}

export const ConversationCompactionDivider = memo(function ConversationCompactionDivider({
  inProgress = false,
  label,
  className,
}: ConversationCompactionDividerProps) {
  const t = useTranslator(uiMessages);
  const text =
    label ?? (inProgress ? t('conversationCompactingContext') : t('conversationCompactedContext'));

  return (
    <div
      role="status"
      data-slot="conversation-compaction-divider"
      className={cn(
        'min-w-0',
        inProgress && '[&_[data-slot=conversation-notice]]:text-subtle-foreground',
        className,
      )}
    >
      <ConversationNotice
        size="compact"
        text={text}
        icon={
          inProgress ? (
            <span className="flex text-info-foreground [&_svg]:size-3">
              <Spinner size="sm" />
            </span>
          ) : (
            <Layers size={12} aria-hidden="true" />
          )
        }
      />
    </div>
  );
});
