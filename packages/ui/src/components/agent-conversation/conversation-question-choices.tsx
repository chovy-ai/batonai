import { RadioGroup as Primitive } from 'radix-ui';
import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';

export interface ConversationQuestionChoice {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly recommended?: boolean;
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
  'flex min-h-7 min-w-0 items-center gap-2 rounded-md px-2 py-1 text-start text-micro text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring data-active:bg-hover data-[state=checked]:bg-hover disabled:opacity-50';

function renderChoiceContent(
  option: ConversationQuestionChoice,
  index: number,
  active: boolean,
  recommendedLabel: string,
) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded-sm font-mono text-[9.5px] leading-none tabular-nums',
          active
            ? 'bg-primary font-semibold text-primary-foreground'
            : 'text-muted-foreground ring-shadow-control forced-colors:border forced-colors:border-control',
        )}
      >
        <span className="translate-y-[0.25px]">{index + 1}</span>
      </span>
      <span className="flex min-w-0 flex-1 -translate-y-[0.5px] flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className={cn('min-w-31.5 wrap-anywhere', active ? 'font-semibold' : 'font-normal')}>
          {option.label}
        </span>
        {option.description && (
          <span className="wrap-anywhere text-[10px] text-muted-foreground">
            {option.description}
          </span>
        )}
      </span>
      {(option.recommended || active) && (
        <span className="ms-auto flex shrink-0 items-center gap-1.5">
          {option.recommended && (
            <span className="translate-y-[0.5px] text-[9.5px] text-muted-foreground">
              {recommendedLabel}
            </span>
          )}
          {active && <Check size={12} aria-hidden="true" className="shrink-0 text-foreground" />}
        </span>
      )}
    </>
  );
}

export const ConversationQuestionChoices = memo(function ConversationQuestionChoices({
  label,
  options,
  selected,
  multiSelect = false,
  disabled = false,
  onToggle,
}: ConversationQuestionChoicesProps) {
  const t = useTranslator(uiMessages);
  const recommendedLabel = t('recommended');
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
        className="m-0 grid min-w-0 gap-1 border-0 p-0"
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
              {renderChoiceContent(option, index, active, recommendedLabel)}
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
      className="grid min-w-0 gap-1"
    >
      {options.map((option, index) => {
        const active = selected.includes(option.value);
        return (
          <Primitive.Item key={option.value} value={option.value} className={choiceRowClass}>
            {renderChoiceContent(option, index, active, recommendedLabel)}
          </Primitive.Item>
        );
      })}
    </Primitive.Root>
  );
});
