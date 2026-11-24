import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Button } from '../button/button';
import { WelcomeSuggestionIcon, type WelcomeSuggestionIconName } from './welcome-suggestion-icon';

interface ConversationWelcomeSuggestionsProps {
  readonly items: readonly { label: string; prompt: string; icon: WelcomeSuggestionIconName }[];
  readonly onSelect: (prompt: string) => void;
  readonly disabled?: boolean;
}

export const ConversationWelcomeSuggestions = memo(function ConversationWelcomeSuggestions({
  items,
  onSelect,
  disabled,
}: ConversationWelcomeSuggestionsProps) {
  const select = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onSelect(event.currentTarget.value);
  });
  return (
    <div
      data-slot="conversation-welcome-suggestions"
      className="mt-3 grid min-w-0 grid-cols-1 gap-x-4 @sm:grid-cols-2"
    >
      <p className="col-span-full mb-1 px-2 text-caption font-medium text-muted-foreground">
        快捷提示
      </p>
      {items.map(({ label, prompt, icon }) => (
        <div
          key={prompt}
          className="min-w-0 border-b border-border [&>button]:w-full [&>button]:justify-start [&>button]:gap-2 [&>button]:px-2 [&>button]:text-caption [&>button]:font-normal [&>button]:focus-visible:-outline-offset-2 [&>button>svg]:text-muted-foreground"
        >
          <Button variant="ghost" size="sm" value={prompt} onClick={select} disabled={disabled}>
            <WelcomeSuggestionIcon name={icon} />
            <span className="min-w-0 truncate">{label}</span>
          </Button>
        </div>
      ))}
    </div>
  );
});
