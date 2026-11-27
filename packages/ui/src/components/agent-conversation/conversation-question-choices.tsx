import { Checkbox as CheckboxPrimitive, RadioGroup as Primitive } from 'radix-ui';
import { type MouseEvent, memo, type ReactNode } from 'react';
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
  readonly actions?: ReactNode;
  readonly onToggle: (value: string) => void;
}

const choiceRowClass =
  'baton-conversation flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2.5 py-1 text-start text-caption text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring data-active:bg-background data-active:ring-shadow-control data-[state=checked]:bg-background data-[state=checked]:ring-shadow-control disabled:opacity-50';

function renderChoiceContent(
  option: ConversationQuestionChoice,
  index: number,
  active: boolean,
  recommendedLabel: string,
  multiSelect = false,
) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-4.5 shrink-0 items-center justify-center rounded-sm font-mono text-[10.5px] leading-none tabular-nums',
          active
            ? 'bg-primary font-semibold text-primary-foreground'
            : 'bg-background text-muted-foreground ring-shadow-control forced-colors:border forced-colors:border-control',
        )}
      >
        <span className="translate-y-[0.25px]">
          {multiSelect ? active && <Check size={10} /> : index + 1}
        </span>
      </span>
      <span className="grid min-w-0 flex-1 gap-px">
        <span
          className={cn(
            'min-w-31.5 wrap-anywhere',
            active
              ? multiSelect
                ? 'font-medium'
                : 'font-semibold'
              : multiSelect
                ? 'font-normal text-muted-foreground'
                : 'font-medium',
          )}
        >
          {option.label}
        </span>
        {option.description && (
          <span className="wrap-anywhere text-[10.5px]/4 text-muted-foreground">
            {option.description}
          </span>
        )}
      </span>
      {(option.recommended || (active && !multiSelect)) && (
        <span className="ms-auto flex shrink-0 items-center gap-1.5">
          {option.recommended && (
            <span className="rounded-sm bg-info px-1.5 py-0.5 text-[9.5px] font-medium text-info-foreground">
              {recommendedLabel}
            </span>
          )}
          {active && !multiSelect && (
            <Check size={12} aria-hidden="true" className="shrink-0 text-foreground" />
          )}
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
  actions,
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
        className="@container m-0 grid min-w-0 grid-cols-1 @sm:grid-cols-2 gap-x-2 gap-y-1.25 border-0 p-0"
      >
        {options.map((option, index) => {
          const active = selected.includes(option.value);
          return (
            <CheckboxPrimitive.Root
              key={option.value}
              type="button"
              checked={active}
              data-option={option.value}
              data-active={active || undefined}
              disabled={disabled}
              onClick={handleMultiClick}
              className={cn(
                choiceRowClass,
                'min-h-6.5 gap-1.75 rounded-md px-2 py-0 text-[11.5px] [&>span:first-child]:size-3.5',
              )}
            >
              {renderChoiceContent(option, index, active, recommendedLabel, true)}
            </CheckboxPrimitive.Root>
          );
        })}
        {actions}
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
      className="grid min-w-0 gap-1.25"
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
