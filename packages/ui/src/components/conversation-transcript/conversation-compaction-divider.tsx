import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Layers } from '../../icons';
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
      className={cn(
        'flex min-h-5 items-center gap-1.5 px-1.5 py-0.5 text-[10px] leading-tight text-muted-foreground',
        className,
      )}
    >
      <Layers size={10} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      <span>{text}</span>
    </div>
  );
});
