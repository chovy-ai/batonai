import { type KeyboardEvent, type MouseEvent, memo, type RefObject } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { type EffortChoiceOption, formatEffortLabel } from './effort-glyph-helpers';

export interface ModelPickerEffortColumnProps {
  readonly modelName?: string;
  readonly reasoningEffort?: string;
  readonly reasoningOptions?: readonly EffortChoiceOption[];
  readonly reasoningLabel?: string;
  readonly defaultBadgeLabel?: string;
  readonly columnRef?: RefObject<HTMLDivElement | null>;
  readonly onChangeReasoningEffort?: (effort: string) => void;
  readonly onFocusSearch?: () => void;
}

const EMPTY_EFFORTS: readonly EffortChoiceOption[] = [];

export const ModelPickerEffortColumn = memo(function ModelPickerEffortColumn({
  modelName,
  reasoningEffort,
  reasoningOptions = EMPTY_EFFORTS,
  reasoningLabel = 'Effort',
  defaultBadgeLabel = 'Default',
  columnRef,
  onChangeReasoningEffort,
  onFocusSearch,
}: ModelPickerEffortColumnProps) {
  const handleEffortClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.effortId;
    if (id !== undefined && onChangeReasoningEffort) {
      onChangeReasoningEffort(id);
    }
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    if (event.key === 'ArrowLeft' && onFocusSearch) {
      event.preventDefault();
      event.stopPropagation();
      onFocusSearch();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[data-effort-row="true"]:not(:disabled)',
      ),
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (buttons.length === 0) {
      return;
    }
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const next = buttons[(index + delta + buttons.length) % buttons.length];
    if (next) {
      event.preventDefault();
      next.focus();
    }
  });

  if (reasoningOptions.length === 0) {
    return null;
  }

  return (
    <div
      ref={columnRef}
      data-model-picker-effort="true"
      className="flex min-h-0 w-48 shrink-0 flex-col border-l border-border/70 bg-muted/40"
    >
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border/70 px-3">
        <span className="shrink-0 text-xs font-medium text-muted-foreground">{reasoningLabel}</span>
        {modelName ? (
          <span className="min-w-0 truncate text-right text-2xs text-muted-foreground/80">
            {modelName}
          </span>
        ) : null}
      </div>

      <div
        role="radiogroup"
        aria-label={reasoningLabel}
        onKeyDown={handleKeyDown}
        className="flex flex-1 flex-col gap-0.5 p-1.5"
      >
        {reasoningOptions.map((option, index) => {
          const active = option.id === reasoningEffort;
          const displayLabel =
            option.label === option.id ? formatEffortLabel(option.id) : option.label;
          const isTabStop = active || (!reasoningEffort && index === 0);
          const button = (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              data-effort-row="true"
              data-effort-id={option.id}
              tabIndex={isTabStop ? 0 : -1}
              onClick={handleEffortClick}
              className={cn(
                'flex h-8 w-full shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-xs outline-none transition-colors',
                'hover:bg-foreground/10 focus-visible:bg-foreground/10',
                active ? 'font-medium text-foreground' : 'text-foreground/85',
              )}
            >
              <span className="min-w-0 flex-1 truncate">{displayLabel}</span>
              {active ? (
                <Check className="size-3.5 shrink-0 text-foreground" aria-hidden />
              ) : option.isDefault ? (
                <span className="shrink-0 text-2xs text-muted-foreground/75">
                  {defaultBadgeLabel}
                </span>
              ) : null}
            </button>
          );

          if (!option.description) {
            return button;
          }

          return (
            <SharedTooltipTrigger
              key={option.id}
              label={option.description}
              side="right"
              className="max-w-56"
            >
              {button}
            </SharedTooltipTrigger>
          );
        })}
      </div>
    </div>
  );
});
