import { type AriaAttributes, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, ChevronsUpDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Command, type CommandOption } from '../command/command';
import { Popover } from '../popover/popover';
import { type FieldSize, fieldSizeStyle, pickerTriggerStyle } from '../shared/field-style';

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
  size?: FieldSize;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  /** Controlled open state for lazy loading or resetting search on close. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Controlled search query for async or external filtering. */
  searchValue?: string;
  /** Called whenever the search input changes. */
  onSearchChange?: (value: string) => void;
  /** Enables local cmdk filtering; defaults to false when onSearchChange is provided. */
  shouldFilter?: boolean;
  /** Shows a loading indicator while async options are being fetched. */
  loading?: boolean;
  /** Status label displayed while loading with no options. */
  loadingText?: string;
  /** Fallback label for the trigger when the selected value is not in the current options list. */
  selectedLabel?: string;
  /** Monospaced identifiers, such as model names, retain their source spelling. */
  valueAppearance?: 'default' | 'mono';
  indicator?: 'chevrons' | 'chevron';
}

export const Combobox = memo(function Combobox({
  label,
  options,
  value,
  onValueChange,
  size = 'default',
  placeholder,
  searchPlaceholder,
  emptyText,
  disabled,
  open,
  onOpenChange,
  searchValue,
  onSearchChange,
  shouldFilter,
  loading,
  loadingText,
  selectedLabel,
  valueAppearance = 'default',
  indicator = 'chevrons',
  ...aria
}: ComboboxProps) {
  const t = useTranslator(uiMessages);
  const Indicator = indicator === 'chevron' ? ChevronDown : ChevronsUpDown;
  const resolvedPlaceholder = placeholder ?? t('selectPlaceholder');
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [cachedSelection, setCachedSelection] = useState<{
    value: string;
    label: string;
  } | null>(null);
  const isOpen = open ?? uncontrolledOpen;

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    if (open === undefined) {
      setUncontrolledOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  });

  const select = usePersistCallback((nextValue: string) => {
    const matched = options.find((option) => option.value === nextValue);
    if (matched) {
      setCachedSelection({ value: nextValue, label: matched.label });
    }
    onValueChange(nextValue);
    handleOpenChange(false);
  });

  const selected =
    value !== undefined ? options.find((option) => option.value === value) : undefined;
  const displayLabel =
    selected?.label ??
    (value
      ? ((cachedSelection?.value === value ? cachedSelection.label : undefined) ?? selectedLabel)
      : undefined);

  return (
    <Popover
      label={label}
      open={isOpen}
      onOpenChange={handleOpenChange}
      padding="none"
      trigger={
        <button
          type="button"
          {...aria}
          disabled={disabled}
          data-slot="combobox"
          className={cn(pickerTriggerStyle, fieldSizeStyle[size])}
        >
          <span
            className={cn(
              'truncate',
              !displayLabel && 'text-muted-foreground',
              valueAppearance === 'mono' && 'font-mono text-label',
            )}
          >
            {displayLabel ?? resolvedPlaceholder}
          </span>
          <Indicator aria-hidden="true" />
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
          searchValue={searchValue}
          onSearchChange={onSearchChange}
          shouldFilter={shouldFilter}
          loading={loading}
          loadingText={loadingText}
        />
      </div>
    </Popover>
  );
});
