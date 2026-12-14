import { Radio as RadioPrimitive } from '@base-ui/react/radio';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';
import { type KeyboardEvent, memo, type RefObject } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check } from '../../icons';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import {
  type EffortChoiceOption,
  findEffortTypeaheadRow,
  formatEffortLabel,
} from './effort-glyph-helpers';

export interface ModelPickerEffortColumnProps {
  readonly modelName?: string;
  readonly reasoningEffort?: string;
  readonly reasoningOptions?: readonly EffortChoiceOption[];
  readonly reasoningLabel?: string;
  readonly noEffortLabel?: string;
  readonly defaultBadgeLabel?: string;
  readonly alwaysShow?: boolean;
  readonly columnRef?: RefObject<HTMLDivElement | null>;
  readonly onChangeReasoningEffort?: (effort: string) => void;
  readonly onFocusSearch?: () => void;
}

const EMPTY_EFFORTS: readonly EffortChoiceOption[] = [];

function resolveEffortDisplayLabel(option: EffortChoiceOption): string {
  return option.label.toLowerCase() === option.id.toLowerCase()
    ? formatEffortLabel(option.id)
    : option.label;
}

const EffortOptionRow = memo(function EffortOptionRow({
  option,
  active,
  defaultBadgeLabel,
}: {
  readonly option: EffortChoiceOption;
  readonly active: boolean;
  readonly defaultBadgeLabel: string;
}) {
  const displayLabel = resolveEffortDisplayLabel(option);
  const radioRow = (
    <RadioPrimitive.Root
      value={option.id}
      data-effort-row="true"
      data-effort-id={option.id}
      data-effort-label={displayLabel}
      className="flex h-8 w-full shrink-0 cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-sm text-foreground outline-none transition-colors hover:bg-foreground/[0.09] focus-visible:bg-foreground/[0.09] data-disabled:cursor-not-allowed data-disabled:opacity-64"
    >
      <span className="min-w-0 flex-1 truncate">{displayLabel}</span>
      {active ? (
        <>
          {option.isDefault ? <span className="sr-only">{defaultBadgeLabel}</span> : null}
          <Check className="size-3.5 shrink-0" aria-hidden />
        </>
      ) : option.isDefault ? (
        <span className="shrink-0 text-xs text-muted-foreground dark:text-muted-foreground/85">
          {defaultBadgeLabel}
        </span>
      ) : null}
    </RadioPrimitive.Root>
  );

  if (!option.description) {
    return radioRow;
  }

  return (
    <SharedTooltipTrigger label={option.description} side="right" className="max-w-56">
      {radioRow}
    </SharedTooltipTrigger>
  );
});

export const ModelPickerEffortColumn = memo(function ModelPickerEffortColumn({
  modelName,
  reasoningEffort,
  reasoningOptions = EMPTY_EFFORTS,
  reasoningLabel = 'Effort',
  noEffortLabel = 'No effort levels',
  defaultBadgeLabel = 'Default',
  alwaysShow = false,
  columnRef,
  onChangeReasoningEffort,
  onFocusSearch,
}: ModelPickerEffortColumnProps) {
  const handleValueChange = usePersistCallback((next: unknown) => {
    if (typeof next === 'string' && onChangeReasoningEffort) {
      onChangeReasoningEffort(next);
    }
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'ArrowLeft' && onFocusSearch) {
      event.preventDefault();
      event.stopPropagation();
      onFocusSearch();
      return;
    }
    const target = findEffortTypeaheadRow(event.currentTarget, event.key);
    if (target) {
      event.preventDefault();
      event.stopPropagation();
      target.focus();
      if (typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ block: 'nearest' });
      }
    }
  });

  if (!alwaysShow && reasoningOptions.length === 0) {
    return null;
  }

  return (
    <div
      ref={columnRef}
      data-model-picker-effort="true"
      className="flex min-h-0 w-48 shrink-0 flex-col border-l border-border/70 bg-muted/40 max-sm:h-52 max-sm:w-full max-sm:border-t max-sm:border-l-0"
    >
      <div className="shrink-0 px-3 pt-2.5">
        <div className="flex h-8.25 -translate-y-px items-center gap-2 border-b border-border/70 pb-1.5 text-sm">
          <span className="shrink-0 text-muted-foreground">{reasoningLabel}</span>
          {modelName ? (
            <span className="ms-auto min-w-0 truncate text-xs text-muted-foreground">
              {modelName}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain px-2 py-1.5">
        {reasoningOptions.length === 0 ? (
          <div className="flex h-8 items-center px-2 text-sm text-muted-foreground">
            {noEffortLabel}
          </div>
        ) : (
          <RadioGroupPrimitive
            aria-label={reasoningLabel}
            value={reasoningEffort ?? ''}
            onValueChange={handleValueChange}
            onKeyDown={handleKeyDown}
            className="flex flex-col gap-0.5"
          >
            {reasoningOptions.map((option) => (
              <EffortOptionRow
                key={option.id}
                option={option}
                active={option.id === reasoningEffort}
                defaultBadgeLabel={defaultBadgeLabel}
              />
            ))}
          </RadioGroupPrimitive>
        )}
      </div>
    </div>
  );
});
