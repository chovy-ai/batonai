import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';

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
      className={cn('flex items-center gap-2 py-1 text-micro text-muted-foreground', className)}
    >
      <span className="h-px flex-1 bg-divider" aria-hidden="true" />
      <span>{text}</span>
      <span className="h-px flex-1 bg-divider" aria-hidden="true" />
    </div>
  );
});
