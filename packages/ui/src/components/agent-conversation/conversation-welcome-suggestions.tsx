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
      className="mt-3 flex min-w-0 flex-wrap justify-center gap-2 [&>button]:h-7.5 [&>button]:gap-1.5 [&>button]:rounded-lg [&>button]:border-border/60 [&>button]:bg-transparent [&>button]:px-3.5 [&>button]:text-caption [&>button]:font-normal [&>button]:text-muted-foreground [&>button:hover]:bg-muted [&>button>svg]:opacity-80"
    >
      {items.map(({ label, prompt, icon }) => (
        <Button
          key={icon}
          variant="outline"
          size="sm"
          value={prompt}
          onClick={select}
          disabled={disabled}
        >
          <WelcomeSuggestionIcon name={icon} />
          {label}
        </Button>
      ))}
    </div>
  );
});
