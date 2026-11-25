import { RadioGroup as Primitive } from 'radix-ui';
import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check } from '../../icons';

export interface ConversationQuestionChoice {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
}

export interface ConversationQuestionChoicesProps {
  readonly label: string;
  readonly options: readonly ConversationQuestionChoice[];
  readonly selected: readonly string[];
  readonly multiSelect?: boolean;
  readonly disabled?: boolean;
  readonly onToggle: (value: string) => void;
}

const choiceRowClass =
  'flex min-w-0 items-start gap-2.5 rounded-md px-2 py-1.5 text-start text-label text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring data-active:bg-selection data-[state=checked]:bg-selection disabled:opacity-50';

export const ConversationQuestionChoices = memo(function ConversationQuestionChoices({
  label,
  options,
  selected,
  multiSelect = false,
  disabled = false,
  onToggle,
}: ConversationQuestionChoicesProps) {
  const handleMultiClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const value = event.currentTarget.dataset.option;
    if (value) {
      onToggle(value);
    }
  });

  if (options.length === 0) {
    return null;
  }

  if (multiSelect) {
    return (
      <fieldset
        data-slot="conversation-question-choices"
        aria-label={label}
        className="m-0 grid min-w-0 gap-0.5 border-0 p-0"
      >
        {options.map((option, index) => {
          const active = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              data-option={option.value}
              data-active={active || undefined}
              disabled={disabled}
              onClick={handleMultiClick}
              className={choiceRowClass}
            >
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border border-border-subtle font-mono text-micro text-muted-foreground tabular-nums"
              >
                {active ? <Check size={11} /> : index + 1}
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="wrap-anywhere font-medium">{option.label}</span>
                {option.description && (
                  <span className="wrap-anywhere text-caption text-muted-foreground">
                    {option.description}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </fieldset>
    );
  }

  return (
    <Primitive.Root
      data-slot="conversation-question-choices"
      aria-label={label}
      value={selected[0] ?? ''}
      onValueChange={onToggle}
      disabled={disabled}
      className="grid min-w-0 gap-0.5"
    >
      {options.map((option, index) => {
        const active = selected.includes(option.value);
        return (
          <Primitive.Item key={option.value} value={option.value} className={choiceRowClass}>
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border border-border-subtle font-mono text-micro text-muted-foreground tabular-nums"
            >
              {active ? <Check size={11} /> : index + 1}
            </span>
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="wrap-anywhere font-medium">{option.label}</span>
              {option.description && (
                <span className="wrap-anywhere text-caption text-muted-foreground">
                  {option.description}
                </span>
              )}
            </span>
          </Primitive.Item>
        );
      })}
    </Primitive.Root>
  );
});
