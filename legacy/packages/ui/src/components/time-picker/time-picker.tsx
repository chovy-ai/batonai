import { RadioGroup as Primitive } from 'radix-ui';
import { type AriaAttributes, memo, useLayoutEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Clock } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { type FieldSize, fieldSizeStyle, pickerTriggerStyle } from '../shared/field-style';

interface TimePickerProps
  extends Pick<
    AriaAttributes,
    'aria-describedby' | 'aria-invalid' | 'aria-label' | 'aria-labelledby'
  > {
  id?: string;
  label: string;
  /** A 24-hour time in HH:mm format. */
  value?: string;
  onValueChange: (time: string | undefined) => void;
  size?: FieldSize;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
}

const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const TimeOptions = memo(function TimeOptions({
  label,
  options,
  value,
  onValueChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onValueChange: (value: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!value) {
      return;
    }
    const list = listRef.current;
    const selected = list?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    if (list && selected) {
      list.scrollTop = selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2;
    }
  }, [value]);

  return (
    <div className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] gap-1 px-1 pt-1">
      <span className="text-center text-caption text-muted-foreground" aria-hidden="true">
        {label}
      </span>
      <Primitive.Root
        ref={listRef}
        aria-label={label}
        value={value}
        onValueChange={onValueChange}
        orientation="vertical"
        loop={false}
        className="baton-scrollbar relative grid max-h-48 min-w-16 content-start gap-0.5 overflow-y-auto overscroll-contain p-1 tabular-nums forced-colors:[&_[aria-checked=true]]:border-current"
      >
        {options.map((option) => (
          <Primitive.Item key={option} asChild value={option}>
            <Button size="sm" variant={option === value ? 'selected' : 'ghost'}>
              {option}
            </Button>
          </Primitive.Item>
        ))}
      </Primitive.Root>
    </div>
  );
});

export const TimePicker = memo(function TimePicker({
  label,
  value,
  onValueChange,
  size = 'default',
  placeholder,
  disabled,
  clearable,
  ...aria
}: TimePickerProps) {
  const t = useTranslator(uiMessages);
  const [open, setOpen] = useState(false);
  const time = value && timePattern.test(value) ? value : '';
  const [hour = '', minute = ''] = time.split(':');
  const selectHour = usePersistCallback((next: string) =>
    onValueChange(`${next}:${minute || '00'}`),
  );
  const selectMinute = usePersistCallback((next: string) =>
    onValueChange(`${hour || '00'}:${next}`),
  );
  const clear = usePersistCallback(() => {
    onValueChange(undefined);
    setOpen(false);
  });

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
          data-slot="time-picker"
          className={cn(pickerTriggerStyle, fieldSizeStyle[size])}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Clock aria-hidden="true" />
            <span className={time ? 'truncate tabular-nums' : 'truncate text-muted-foreground'}>
              {time || placeholder || t('timePickerPlaceholder')}
            </span>
          </span>
        </button>
      }
    >
      <div className="flex max-h-[calc(var(--radix-popover-content-available-height)-2px)] flex-col">
        <div className="grid min-h-0 grid-cols-2 [&>*+*]:ring-shadow-divider-start p-1">
          <TimeOptions
            label={t('timePickerHours')}
            options={hours}
            value={hour}
            onValueChange={selectHour}
          />
          <TimeOptions
            label={t('timePickerMinutes')}
            options={minutes}
            value={minute}
            onValueChange={selectMinute}
          />
        </div>
        {clearable && time && (
          <div className="flex shrink-0 justify-end ring-shadow-divider-top px-2 py-1.5">
            <Button size="sm" variant="ghost" onClick={clear}>
              {t('clearTime')}
            </Button>
          </div>
        )}
      </div>
    </Popover>
  );
});
