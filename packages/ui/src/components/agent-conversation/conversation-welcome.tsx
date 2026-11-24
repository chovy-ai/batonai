import { memo, type ReactNode } from 'react';
import { Terminal } from '../../icons';
import { Select, type SelectOption } from '../select/select';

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
      <div className="m-auto grid w-full max-w-(--baton-conversation-width) min-w-0 shrink-0 gap-3 px-4 py-5 @lg:px-6">
        <header
          data-slot="conversation-welcome-title"
          className="flex min-w-0 flex-wrap items-center justify-between gap-2"
        >
          <h2 className="flex min-w-0 items-center gap-2 text-heading font-semibold tracking-tight">
            <Terminal className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            新对话
          </h2>
          <div className="max-w-full rounded-md border border-border bg-sidebar">
            <Select
              aria-label="选择智能体"
              appearance="directory"
              placeholder="选择智能体"
              size="sm"
              value={provider}
              options={providers}
              onValueChange={onProviderChange}
              disabled={providerDisabled}
            />
          </div>
        </header>
        {composer}
        {suggestions}
      </div>
    </div>
  );
});
