import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { BatonMark } from '../../icons';
import { Select, type SelectOption } from '../select/select';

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
        className="flex min-h-full w-full flex-1 flex-col gap-6 pt-6 pb-6"
      >
        <div className="my-auto flex shrink-0 flex-col items-center pb-24">
          <div className="flex shrink-0 flex-col items-center justify-center gap-3 px-4 @lg:px-6">
            <BatonMark size={36} className="text-foreground opacity-85" aria-hidden="true" />
            {title && (
              <h2
                data-slot="conversation-welcome-title"
                className="text-center text-welcome font-semibold tracking-tight text-foreground"
              >
                {title}
              </h2>
            )}
            {showProviderSelect && (
              <div className="max-w-full rounded-lg border border-divider bg-background">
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
        </div>
        <div className="mx-auto w-full min-w-0 max-w-[780px] shrink-0 px-3 @xl:px-5">
          {composer}
        </div>
      </div>
    </div>
  );
});
