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
      className="baton-conversation-workspace @container baton-scrollbar relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain"
    >
      {headerAction && (
        <div className="absolute top-0 right-0 flex h-(--baton-page-header-height) items-center justify-end px-3">
          {headerAction}
        </div>
      )}
      <div
        data-slot="conversation-welcome-content"
        className={cn(
          'my-auto flex shrink-0 flex-col items-center gap-5 pt-4 pb-10 @xl:pb-16 [@media(min-height:42rem)]:@xl:pb-36',
          conversationColumnInset,
        )}
      >
        <div className="flex shrink-0 flex-col items-center justify-center gap-2 px-1 @lg:px-3">
          <BatonMark size={40} className="text-foreground opacity-88" aria-hidden="true" />
          {title && (
            <h2
              data-slot="conversation-welcome-title"
              className="-translate-y-px text-center text-welcome font-semibold text-foreground"
            >
              {title}
            </h2>
          )}
          {showProviderSelect && (
            <div className="max-w-full rounded-lg bg-background ring-shadow-divider forced-colors:border forced-colors:border-divider">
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
        <div className="w-full min-w-0 shrink-0">{composer}</div>
      </div>
    </div>
  );
});
