import { type MouseEventHandler, memo, useId } from 'react';
import { formatQuestionChoice } from '../../format';
import { cn } from '../../lib/cn';
import { Checkbox } from '../checkbox/checkbox';
import { Kbd } from '../kbd/kbd';
import type { ConversationQuestionChoice } from './conversation-question-choices';

export const ConversationQuestionCheck = memo(function ConversationQuestionCheck({
  option,
  checked,
  disabled,
  shortcut,
  recommendedLabel,
  onClick,
}: {
  readonly option: ConversationQuestionChoice;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly shortcut?: number;
  readonly recommendedLabel: string;
  readonly onClick: MouseEventHandler<HTMLButtonElement>;
}) {
  const { label: text, recommended } = formatQuestionChoice(option.label);
  const description = option.description !== option.label ? option.description : undefined;
  const inputId = useId();
  const descriptionId = `${inputId}-description`;
  return (
    <label
      htmlFor={inputId}
      className={cn(
        'flex min-h-8 min-w-0 items-start gap-2 rounded-md px-2 py-1.5 text-start text-label',
        disabled ? 'opacity-50' : 'cursor-pointer hover:bg-hover',
      )}
    >
      <span className="flex h-5 shrink-0 items-center">
        <Checkbox
          id={inputId}
          aria-label={option.label}
          aria-describedby={description ? descriptionId : undefined}
          checked={checked}
          data-option={option.value}
          disabled={disabled}
          onClick={onClick}
        />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5 wrap-anywhere">
        <span className="leading-5 text-foreground" dir="auto">
          {text}
          {(option.recommended || recommended) && (
            <span className="ms-2 text-caption text-muted-foreground">{recommendedLabel}</span>
          )}
        </span>
        {description && (
          <span id={descriptionId} className="text-caption text-muted-foreground" dir="auto">
            {description}
          </span>
        )}
      </span>
      {shortcut && (
        <span aria-hidden="true" className="flex h-5 shrink-0 items-center">
          <Kbd size="hint">{shortcut}</Kbd>
        </span>
      )}
    </label>
  );
});
