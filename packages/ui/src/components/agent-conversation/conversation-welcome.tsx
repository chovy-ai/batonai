import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Select, type SelectOption } from '../select/select';
import { conversationColumnInset } from '../shared/conversation-column';
import { VinylCarousel } from './vinyl/vinyl-carousel';

interface ConversationWelcomeProps {
  readonly provider: string;
  readonly providers: readonly SelectOption[];
  readonly onProviderChange: (provider: string) => void;
  readonly providerDisabled?: boolean;
  readonly composer: ReactNode;
  readonly suggestions?: ReactNode;
}

/** Keeps an empty conversation's editor in view as its available height changes. */
export const ConversationWelcome = memo(function ConversationWelcome({
  provider,
  providers,
  onProviderChange,
  providerDisabled,
  composer,
  suggestions,
}: ConversationWelcomeProps) {
  return (
    <div
      data-slot="conversation-welcome"
      className="@container baton-scrollbar flex min-h-0 min-w-0 flex-1 flex-col overflow-auto"
    >
      <div
        className={cn(
          'm-auto grid w-full max-w-(--baton-reading-width) min-w-0 shrink-0 gap-3 px-4 py-5',
          conversationColumnInset,
        )}
      >
        <header
          data-slot="conversation-welcome-title"
          className="flex min-w-0 flex-col items-center gap-8 px-3 pb-3 text-center"
        >
          <VinylCarousel
            provider={provider}
            providers={providers}
            onProviderChange={onProviderChange}
            disabled={providerDisabled}
          />
          <h2 className="text-heading font-medium">
            需要{' '}
            <Select
              aria-label="选择智能体"
              appearance="heading"
              value={provider}
              options={providers}
              onValueChange={onProviderChange}
              disabled={providerDisabled}
            />{' '}
            帮你做些什么？
          </h2>
        </header>
        {composer}
        {suggestions}
      </div>
    </div>
  );
});
