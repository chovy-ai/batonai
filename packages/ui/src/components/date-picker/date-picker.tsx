import { type AriaAttributes, memo, useState } from 'react';
import type { Matcher } from 'react-day-picker';
import { usePersistCallback } from '../../hooks/use-persist-callback';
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
  placeholder?: string;
  disabled?: boolean;
  disabledDates?: Matcher | Matcher[];
  defaultMonth?: Date;
  clearable?: boolean;
}

const formatDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' });

export const DatePicker = memo(function DatePicker({
  label,
  value,
  onValueChange,
  size = 'default',
  placeholder = '选择日期',
  disabled,
  disabledDates,
  defaultMonth,
  clearable,
  ...aria
}: DatePickerProps) {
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
      trigger={
        <button
          type="button"
          {...aria}
          disabled={disabled}
          data-slot="date-picker"
          className={cn(pickerTriggerStyle, fieldSizeStyle[size])}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <CalendarDays aria-hidden="true" />
            <span className={value ? 'truncate' : 'truncate text-muted-foreground'}>
              {value ? formatDate.format(value) : placeholder}
            </span>
          </span>
        </button>
      }
    >
      <Calendar
        mode="single"
        required={!clearable}
        defaultMonth={value ?? defaultMonth}
        selected={value}
        disabled={disabledDates}
        onSelect={select}
        autoFocus
      />
      {clearable && value && (
        <div className="mt-2 flex justify-end border-t border-border pt-2">
          <Button size="sm" variant="ghost" onClick={clear}>
            清除日期
          </Button>
        </div>
      )}
    </Popover>
  );
});
