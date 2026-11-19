import { type AriaAttributes, memo, useState } from 'react';
import { usePersistCallback } from '../hooks/use-persist-callback';
import { ChevronsUpDown } from '../icons';
import { Command, type CommandOption } from './command';
import { pickerTriggerStyle } from './field-style';
import { Popover } from './popover';

interface ComboboxProps
  extends Pick<
    AriaAttributes,
    'aria-describedby' | 'aria-invalid' | 'aria-label' | 'aria-labelledby'
  > {
  id?: string;
  label: string;
  options: readonly CommandOption[];
  value?: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
}

export const Combobox = memo(function Combobox({
  label,
  options,
  value,
  onValueChange,
  placeholder = '请选择',
  searchPlaceholder,
  emptyText,
  disabled,
  ...aria
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const select = usePersistCallback((nextValue: string) => {
    onValueChange(nextValue);
    setOpen(false);
  });
  const selected = options.find((option) => option.value === value);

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
          data-slot="combobox"
          className={pickerTriggerStyle}
        >
          <span className={selected ? 'truncate' : 'truncate text-muted-foreground'}>
            {selected?.label ?? placeholder}
          </span>
          <ChevronsUpDown aria-hidden="true" />
        </button>
      }
    >
      <div className="w-64 max-w-(--radix-popover-content-available-width)">
        <Command
          label={label}
          options={options}
          selectedValue={value ?? ''}
          onSelect={select}
          placeholder={searchPlaceholder}
          emptyText={emptyText}
        />
      </div>
    </Popover>
  );
});
