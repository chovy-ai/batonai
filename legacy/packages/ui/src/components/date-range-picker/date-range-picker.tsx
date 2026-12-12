import { type AriaAttributes, memo, useMemo, useState } from 'react';
import { type DateRange, formatDateRange } from '../../format';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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
  placeholder,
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
  const t = useTranslator(uiMessages);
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
            {summary ?? placeholder ?? t('dateRangePickerPlaceholder')}
          </span>
        </span>
      </button>
    );

  return (
    <Popover
      label={label}
      open={open}
      onOpenChange={handleOpenChange}
      trigger={trigger}
      padding="none"
    >
      <div className="flex max-h-[calc(var(--radix-popover-content-available-height)-2px)] flex-col">
        <div className="baton-scrollbar min-h-0 overflow-y-auto overscroll-contain">
          <div className="flex flex-col sm:flex-row">
            {presets && presets.length > 0 && (
              <div className="flex flex-wrap gap-0.5 ring-shadow-divider-bottom p-2 sm:w-32 sm:shrink-0 sm:flex-col sm:ring-shadow-divider-end">
                {presets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={isMatchingRange(value, preset.range)}
                    onClick={() => handlePreset(preset)}
                    className="min-h-(--baton-control-height-sm) rounded-md px-(--baton-control-padding-compact) py-1 text-start text-body wrap-anywhere hover:bg-selection focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-pressed:bg-selection aria-pressed:font-medium aria-pressed:hover:bg-selection-hover forced-colors:aria-pressed:underline"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
            <div className="min-w-0 p-2">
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
            </div>
          </div>
        </div>
        {clearable && Boolean(value?.from || draft?.from) && (
          <div className="flex shrink-0 justify-end ring-shadow-divider-top px-2 py-1.5">
            <Button size="sm" variant="ghost" onClick={handleClear}>
              {t('clearDate')}
            </Button>
          </div>
        )}
      </div>
    </Popover>
  );
});
