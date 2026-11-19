import { type AriaAttributes, memo, useMemo, useState } from 'react';
import { type DateRange, formatDateRange } from '../../format';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { CalendarDays } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Calendar } from '../calendar/calendar';
import { FilterChip } from '../filter-chip/filter-chip';
import { Popover } from '../popover/popover';
import { fieldSizeStyle, pickerTriggerStyle } from '../shared/field-style';
import { buildDisabledMatchers, type DateRangePreset, isMatchingRange } from './date-range-utils';

export type { DateRange } from '../../format';
export type { DateRangePreset } from './date-range-utils';

export interface DateRangePickerProps
  extends Pick<
    AriaAttributes,
    'aria-describedby' | 'aria-invalid' | 'aria-label' | 'aria-labelledby'
  > {
  id?: string;
  label: string;
  value?: DateRange;
  onValueChange: (range: DateRange | undefined) => void;
  variant?: 'field' | 'filter';
  size?: 'sm' | 'default';
  placeholder?: string;
  numberOfMonths?: 1 | 2;
  presets?: readonly DateRangePreset[];
  minDate?: Date;
  maxDate?: Date;
  isDateDisabled?: (date: Date) => boolean;
  defaultMonth?: Date;
  now?: Date;
  clearable?: boolean;
  disabled?: boolean;
}

export const DateRangePicker = memo(function DateRangePicker({
  id,
  label,
  value,
  onValueChange,
  variant = 'field',
  size,
  placeholder = '选择日期范围',
  numberOfMonths = 2,
  presets,
  minDate,
  maxDate,
  isDateDisabled,
  defaultMonth,
  now,
  clearable = true,
  disabled,
  ...aria
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();
  const resolvedSize = size ?? (variant === 'filter' ? 'sm' : 'default');

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setDraft(undefined);
    }
  });

  const handleSelect = usePersistCallback((nextRange: DateRange | undefined) => {
    if (!nextRange?.from) {
      if (clearable) {
        setDraft(undefined);
        onValueChange(undefined);
      }
      return;
    }
    if (nextRange.to) {
      setDraft(undefined);
      onValueChange(nextRange);
      setOpen(false);
    } else {
      setDraft(nextRange);
    }
  });

  const handleClear = usePersistCallback(() => {
    setDraft(undefined);
    onValueChange(undefined);
    setOpen(false);
  });

  const handlePreset = usePersistCallback((preset: DateRangePreset) => {
    setDraft(undefined);
    onValueChange(preset.range);
    setOpen(false);
  });

  const disabledMatchers = useMemo(
    () => buildDisabledMatchers(minDate, maxDate, isDateDisabled),
    [minDate, maxDate, isDateDisabled],
  );
  const formatOptions = useMemo(() => (now ? { now } : undefined), [now]);
  const summary = value?.from ? formatDateRange(value, formatOptions) : undefined;
  const activeSelection = draft ?? value;

  const trigger =
    variant === 'filter' ? (
      <FilterChip
        id={id}
        label={label}
        summary={summary}
        icon={<CalendarDays aria-hidden="true" />}
        size={resolvedSize}
        showChevron
        onClear={clearable ? handleClear : undefined}
        disabled={disabled}
        {...aria}
      />
    ) : (
      <button
        id={id}
        type="button"
        {...aria}
        disabled={disabled}
        data-slot="date-range-picker"
        className={cn(
          pickerTriggerStyle,
          fieldSizeStyle[resolvedSize],
          resolvedSize === 'sm' && 'rounded-md',
        )}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <CalendarDays aria-hidden="true" />
          <span className={summary ? 'truncate' : 'truncate text-muted-foreground'}>
            {summary ?? placeholder}
          </span>
        </span>
      </button>
    );

  return (
    <Popover label={label} open={open} onOpenChange={handleOpenChange} trigger={trigger}>
      <div className="flex flex-col gap-3 sm:flex-row">
        {presets && presets.length > 0 && (
          <div className="flex flex-row flex-wrap gap-1 border-b border-border pb-2 sm:w-32 sm:flex-col sm:border-r sm:border-b-0 sm:pr-3 sm:pb-0">
            {presets.map((preset) => {
              const active = isMatchingRange(value, preset.range);
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handlePreset(preset)}
                  className={cn(
                    'rounded-md px-2 py-1.5 text-left text-label text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                    active ? 'bg-selection font-medium hover:bg-selection-hover' : 'hover:bg-muted',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        )}
        <div className="min-w-0">
          <Calendar
            mode="range"
            required={!clearable}
            resetOnSelect
            numberOfMonths={numberOfMonths}
            showOutsideDays={numberOfMonths === 1}
            defaultMonth={value?.from ?? defaultMonth}
            today={now}
            selected={activeSelection}
            disabled={disabledMatchers}
            onSelect={handleSelect}
            autoFocus
          />
          {clearable && Boolean(value?.from || draft?.from) && (
            <div className="mt-2 flex justify-end border-t border-border pt-2">
              <Button size="sm" variant="ghost" onClick={handleClear}>
                清除日期
              </Button>
            </div>
          )}
        </div>
      </div>
    </Popover>
  );
});
