import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { CheckboxMark } from '../checkbox/checkbox-mark';
import { Kbd } from '../kbd/kbd';
import type { QuestionOptionItem } from './question-card';

export interface QuestionOptionsListProps {
  readonly questionId: string;
  readonly options: readonly QuestionOptionItem[];
  readonly multiSelect: boolean;
  readonly chosen: readonly string[];
  readonly optimisticLabel?: string;
  readonly disabled: boolean;
  readonly onSelect: (label: string) => void;
}

function renderOptionRadio(checked: boolean) {
  return (
    <span
      aria-hidden
      data-slot="option-radio"
      data-checked={checked ? '' : undefined}
      className={cn(
        'relative inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-foreground/55 bg-background dark:bg-input/32',
        checked ? 'border-primary shadow-none' : 'shadow-xs/5',
      )}
    >
      {checked ? (
        <span className="absolute -inset-px flex items-center justify-center rounded-full bg-primary before:size-1.5 before:rounded-full before:bg-primary-foreground" />
      ) : null}
    </span>
  );
}

export const QuestionOptionsList = memo(function QuestionOptionsList({
  questionId,
  options,
  multiSelect,
  chosen,
  optimisticLabel,
  disabled,
  onSelect,
}: QuestionOptionsListProps) {
  const handleOptionClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const label = event.currentTarget.dataset.optionLabel;
    if (label) {
      onSelect(label);
    }
  });

  if (options.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1">
      {options.map((option, index) => {
        const active = optimisticLabel === option.label || chosen.includes(option.label);
        return (
          <button
            key={`${questionId}:${option.label}`}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            data-option-label={option.label}
            onClick={handleOptionClick}
            className={cn(
              'flex w-full cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/60',
              active ? 'bg-accent text-accent-foreground' : 'hover:bg-muted/60',
              disabled && 'cursor-not-allowed opacity-50',
            )}
          >
            <span className="pointer-events-none flex h-5 shrink-0 items-center">
              {multiSelect ? (
                <CheckboxMark checked={active} variant="contrast" />
              ) : (
                renderOptionRadio(active)
              )}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-medium">{option.label}</span>
              {option.description ? (
                <span className="text-2xs text-muted-foreground">{option.description}</span>
              ) : null}
            </span>
            {index < 9 ? (
              <span className="flex h-5 shrink-0 items-center">
                <Kbd>{index + 1}</Kbd>
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
});
