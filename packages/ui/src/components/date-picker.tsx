import { type AriaAttributes, memo, useState } from 'react';
import type { Matcher } from 'react-day-picker';
import { usePersistCallback } from '../hooks/use-persist-callback';
import { CalendarDays } from '../icons';
import { Button } from './button';
import { Calendar } from './calendar';
import { Popover } from './popover';

interface DatePickerProps
  extends Pick<
    AriaAttributes,
    'aria-describedby' | 'aria-invalid' | 'aria-label' | 'aria-labelledby'
  > {
  id?: string;
  label: string;
  value?: Date;
  onValueChange: (date: Date | undefined) => void;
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
        <Button {...aria} variant="outline" disabled={disabled}>
          <CalendarDays aria-hidden="true" />
          {value ? formatDate.format(value) : placeholder}
        </Button>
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
