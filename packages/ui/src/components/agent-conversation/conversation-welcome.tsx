import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { BatonMark } from '../../icons';
import { cn } from '../../lib/cn';
import { Select, type SelectOption } from '../select/select';
import { conversationColumnInset } from '../shared/conversation-column';

export interface ConversationWelcomeProps {
  readonly title?: string;
  readonly headerAction?: ReactNode;
  readonly provider?: string;
  readonly providers?: readonly SelectOption[];
  readonly onProviderChange?: (provider: string) => void;
  readonly providerDisabled?: boolean;
  readonly composer: ReactNode;
}

/** Optically centered empty-conversation hero grouped cleanly with the composer. */
export const ConversationWelcome = memo(function ConversationWelcome({
  title,
  headerAction,
  provider,
  providers,
  onProviderChange,
  providerDisabled,
  composer,
}: ConversationWelcomeProps) {
  const t = useTranslator(uiMessages);
  const showProviderSelect =
    provider !== undefined && providers !== undefined && onProviderChange !== undefined;

  return (
    <div
      data-slot="conversation-welcome"
      className="@container baton-scrollbar flex min-h-0 min-w-0 flex-1 flex-col overflow-auto"
    >
      {headerAction && (
        <div className="flex h-(--baton-page-header-height) shrink-0 items-center justify-end px-3">
          {headerAction}
        </div>
      )}
      <div
        data-slot="conversation-welcome-content"
        className="my-auto flex w-full shrink-0 flex-col gap-6 pt-6 pb-12 @xl:pb-16"
      >
        <div className="flex shrink-0 flex-col items-center justify-center gap-3 px-4 @lg:px-6">
          <BatonMark size={36} className="text-foreground opacity-85" aria-hidden="true" />
          {title && (
            <h2
              data-slot="conversation-welcome-title"
              className="text-center text-heading font-semibold tracking-tight text-foreground"
            >
              {title}
            </h2>
          )}
          {showProviderSelect && (
            <div className="max-w-full rounded-lg border border-divider bg-sidebar">
              <Select
                aria-label={t('conversationSelectAgent')}
                appearance="directory"
                placeholder={t('conversationSelectAgent')}
                size="default"
                value={provider}
                options={providers}
                onValueChange={onProviderChange}
                disabled={providerDisabled}
              />
            </div>
          )}
        </div>
        <div className={cn('min-w-0 shrink-0', conversationColumnInset)}>{composer}</div>
      </div>
    </div>
  );
});
