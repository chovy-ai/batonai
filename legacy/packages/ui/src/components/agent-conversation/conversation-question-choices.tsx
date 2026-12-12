import { RadioGroup as Primitive } from 'radix-ui';
import { type KeyboardEvent, type MouseEvent, memo, type ReactNode } from 'react';
import { formatQuestionChoice } from '../../format';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';
import { ConversationQuestionCheck } from './conversation-question-check';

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
  readonly showShortcuts?: boolean;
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
        <span className="translate-y-[0.1px]">{index + 1}</span>
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span
          className={cn(
            'min-w-31.5 -translate-y-[1.1px] wrap-anywhere',
            active ? 'font-semibold' : 'font-medium',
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
      {(recommended || active) && (
        <span className="ms-auto flex shrink-0 items-center gap-2">
          {recommended && (
            <span className="flex h-5.5 items-center rounded-(--baton-radius-thumbnail) bg-accent-surface px-2 text-stream-timestamp font-medium text-accent-subtle">
              <span className="-translate-y-[0.1px]">{recommendedLabel}</span>
            </span>
          )}
          {active && <Check size={14} aria-hidden="true" className="shrink-0 text-foreground" />}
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
  showShortcuts = false,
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
      event.repeat ||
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
    // The checkbox primitive reserves Enter. Handle it before the native key handler.
    if (onConfirm) {
      event.preventDefault();
      onConfirm();
    } else if (multiSelect && event.target.dataset.option) {
      event.preventDefault();
      onToggle(event.target.dataset.option);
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
        onKeyDownCapture={confirm}
        className="m-0 grid min-w-0 grid-cols-1 border-0 p-0"
      >
        {options.map((option, index) => (
          <ConversationQuestionCheck
            key={option.value}
            option={option}
            checked={selected.includes(option.value)}
            disabled={disabled}
            shortcut={showShortcuts && index < 9 ? index + 1 : undefined}
            recommendedLabel={recommendedLabel}
            onClick={handleMultiClick}
          />
        ))}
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
