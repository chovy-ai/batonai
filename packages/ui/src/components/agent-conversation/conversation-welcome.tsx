import { memo, type ReactNode } from 'react';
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

/** Centered empty-conversation hero with bottom-docked composer matching v18 layout. */
export const ConversationWelcome = memo(function ConversationWelcome({
  title,
  headerAction,
  provider,
  providers,
  onProviderChange,
  providerDisabled,
  composer,
}: ConversationWelcomeProps) {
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
      <div className="flex shrink-0 grow flex-col items-center justify-center gap-3.5 px-4 py-8 @lg:px-6">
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
              aria-label="选择智能体"
              appearance="directory"
              placeholder="选择智能体"
              size="default"
              value={provider}
              options={providers}
              onValueChange={onProviderChange}
              disabled={providerDisabled}
            />
          </div>
        )}
      </div>
      <div className="mx-auto w-full max-w-(--baton-conversation-width) min-w-0 shrink-0 px-4 pb-6 @lg:px-6">
        {composer}
      </div>
    </div>
  );
});
