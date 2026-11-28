import { Checkbox as CheckboxPrimitive, RadioGroup as Primitive } from 'radix-ui';
import { type KeyboardEvent, type MouseEvent, memo, type ReactNode } from 'react';
import { formatQuestionChoice } from '../../format';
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
  readonly onConfirm?: () => void;
}

const choiceRowClass =
  'baton-conversation flex min-h-12.5 min-w-0 items-center gap-2.5 rounded-(--baton-radius-question-choice) px-2.5 py-1 text-start text-stream-label text-foreground motion-safe:transition-colors hover:bg-hover focus-visible:ring-shadow-control data-active:bg-background data-active:ring-shadow-control data-[state=checked]:bg-background data-[state=checked]:ring-shadow-control disabled:opacity-50';

function renderChoiceContent(
  option: ConversationQuestionChoice,
  index: number,
  active: boolean,
  recommendedLabel: string,
  multiSelect = false,
) {
  const { label, recommended: marked } = formatQuestionChoice(option.label);
  const recommended = option.recommended || marked;
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-5.5 shrink-0 items-center justify-center rounded-(--baton-radius-thumbnail) font-mono text-caption leading-none tabular-nums',
          active
            ? 'bg-primary font-semibold text-primary-foreground'
            : 'bg-background text-muted-foreground ring-shadow-control forced-colors:border forced-colors:border-control',
        )}
      >
        <span className="translate-y-[0.1px]">
          {multiSelect ? active && <Check size={12} /> : index + 1}
        </span>
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span
          className={cn(
            'min-w-31.5 wrap-anywhere',
            !multiSelect && '-translate-y-[1.1px]',
            multiSelect && (active ? 'question-heading-baseline' : 'translate-y-[0.4px]'),
            active
              ? multiSelect
                ? 'font-medium'
                : 'font-semibold'
              : multiSelect
                ? 'font-normal text-muted-foreground'
                : 'font-medium',
          )}
        >
          {label}
        </span>
        {option.description && (
          <span className="-translate-y-[1.4px] wrap-anywhere text-caption/4.25 text-muted-foreground">
            {option.description}
          </span>
        )}
      </span>
      {(recommended || (active && !multiSelect)) && (
        <span className="ms-auto flex shrink-0 items-center gap-2">
          {recommended && (
            <span className="flex h-5.5 items-center rounded-(--baton-radius-thumbnail) bg-accent-surface px-2 text-stream-timestamp font-medium text-accent-subtle">
              <span className="-translate-y-[0.1px]">{recommendedLabel}</span>
            </span>
          )}
          {active && !multiSelect && (
            <Check size={14} aria-hidden="true" className="shrink-0 text-foreground" />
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
  onConfirm,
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
  const confirm = usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    if (
      disabled ||
      !onConfirm ||
      event.key !== 'Enter' ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      !(event.target instanceof HTMLElement) ||
      !event.target.closest('[role=radio],[role=checkbox]')
    ) {
      return;
    }
    // Radio/checkbox primitives reserve Enter; confirm before their default key handler.
    event.preventDefault();
    onConfirm();
  });

  if (options.length === 0) {
    return null;
  }

  if (multiSelect) {
    return (
      <fieldset
        data-slot="conversation-question-choices"
        aria-label={label}
        onKeyDownCapture={confirm}
        className="@container m-0 grid min-w-0 grid-cols-1 @sm:grid-cols-2 gap-x-2.5 gap-y-2 border-0 p-0"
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
                'min-h-7.5 gap-2 rounded-(--baton-radius-question-action) bg-background px-2.5 py-0 text-stream-label ring-shadow-divider [&>span:first-child]:size-4 [&>span:first-child]:rounded-sm [&:nth-last-of-type(1):nth-of-type(odd)]:col-span-full',
              )}
            >
              {renderChoiceContent(option, index, active, recommendedLabel, true)}
            </CheckboxPrimitive.Root>
          );
        })}
        {actions && (
          <div className="col-span-full mt-0.25 flex h-10 items-center justify-end px-0.5 ring-shadow-divider-top">
            {actions}
          </div>
        )}
      </fieldset>
    );
  }

  return (
    <Primitive.Root
      data-slot="conversation-question-choices"
      aria-label={label}
      onKeyDownCapture={confirm}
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
