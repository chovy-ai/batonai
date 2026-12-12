import { type AriaAttributes, memo, useState } from 'react';
import type { Matcher } from 'react-day-picker';
import { formatCalendarDate } from '../../format';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CalendarDays } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Calendar } from '../calendar/calendar';
import { Popover } from '../popover/popover';
import { type FieldSize, fieldSizeStyle, pickerTriggerStyle } from '../shared/field-style';

interface DatePickerProps
  extends Pick<
    AriaAttributes,
    'aria-describedby' | 'aria-invalid' | 'aria-label' | 'aria-labelledby'
  > {
  id?: string;
  label: string;
  value?: Date;
  onValueChange: (date: Date | undefined) => void;
  size?: FieldSize;
  appearance?: 'field' | 'inline';
  placeholder?: string;
  disabled?: boolean;
  disabledDates?: Matcher | Matcher[];
  defaultMonth?: Date;
  clearable?: boolean;
}

export const DatePicker = memo(function DatePicker({
  label,
  value,
  onValueChange,
  size = 'default',
  appearance = 'field',
  placeholder,
  disabled,
  disabledDates,
  defaultMonth,
  clearable,
  ...aria
}: DatePickerProps) {
  const t = useTranslator(uiMessages);
  const [open, setOpen] = useState(false);
  const select = usePersistCallback((date: Date | undefined) => {
    onValueChange(date);
    setOpen(false);
  });
  const clear = usePersistCallback(() => select(undefined));

  return (
    <Popover
      label={label}
      open={open}
      onOpenChange={setOpen}
      padding="none"
      trigger={
        <button
          type="button"
          {...aria}
          disabled={disabled}
          data-slot="date-picker"
          className={cn(
            pickerTriggerStyle,
            fieldSizeStyle[size],
            appearance === 'inline' &&
              'h-6 w-auto gap-1.5 rounded-md bg-transparent px-0 font-mono text-task-property text-subtle-foreground shadow-none hover:bg-hover',
          )}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {appearance !== 'inline' && <CalendarDays aria-hidden="true" />}
            <span className={value ? 'truncate' : 'truncate text-muted-foreground'}>
              {value ? formatCalendarDate(value) : (placeholder ?? t('datePickerPlaceholder'))}
            </span>
          </span>
        </button>
      }
    >
      <div className="flex max-h-[calc(var(--radix-popover-content-available-height)-2px)] flex-col">
        <div className="baton-scrollbar min-h-0 overflow-y-auto overscroll-contain p-2">
          <Calendar
            mode="single"
            required={!clearable}
            defaultMonth={value ?? defaultMonth}
            selected={value}
            disabled={disabledDates}
            onSelect={select}
            autoFocus
          />
        </div>
        {clearable && value && (
          <div className="flex shrink-0 justify-end ring-shadow-divider px-2 py-1.5">
            <Button size="sm" variant="ghost" onClick={clear}>
              {t('clearDate')}
            </Button>
          </div>
        )}
      </div>
    </Popover>
  );
});
