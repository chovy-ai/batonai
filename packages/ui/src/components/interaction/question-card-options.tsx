import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { CheckboxMark } from '../checkbox/checkbox-mark';
import { Kbd } from '../kbd/kbd';
import { MarkdownContent } from '../markdown/markdown-content';
import type { QuestionOptionItem } from './question-card';

export interface QuestionOptionsListProps {
  readonly questionId: string;
  readonly options: readonly QuestionOptionItem[];
  readonly multiSelect: boolean;
  readonly chosen: readonly string[];
  readonly optimisticLabel?: string;
  readonly shortcutPrefix?: string;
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
  shortcutPrefix = '',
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
    <div className="flex flex-col">
      {options.map((option, index) => {
        const active = optimisticLabel === option.label || chosen.includes(option.label);
        return (
          <div key={`${questionId}:${option.label}`}>
            <button
              type="button"
              aria-pressed={active}
              disabled={disabled}
              data-option-label={option.label}
              onClick={handleOptionClick}
              className={cn(
                'group flex w-full items-start gap-2.5 rounded-md bg-transparent py-1.5 ps-2 pe-1.5 text-left outline-none transition-colors duration-150 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary/25 sm:ps-1.5',
                active ? 'text-foreground' : 'text-foreground/70 hover:bg-muted/30',
                disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
              )}
            >
              <span className="pointer-events-none flex h-5 shrink-0 items-center">
                {multiSelect ? (
                  <CheckboxMark checked={active} variant="contrast" />
                ) : (
                  renderOptionRadio(active)
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-medium">{option.label}</span>
                {option.description && option.description !== option.label ? (
                  <span className="text-2xs text-secondary-label">{option.description}</span>
                ) : null}
              </span>
              {index < 9 ? (
                <span className="flex h-5 min-w-7 shrink-0 items-center justify-end sm:min-w-6">
                  <Kbd>{`${shortcutPrefix}${index + 1}`}</Kbd>
                </span>
              ) : null}
            </button>
            {option.preview ? (
              <MarkdownContent
                text={option.preview}
                className="ps-9 pe-2 pb-1.5 text-xs text-foreground/70 sm:ps-8"
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
});
