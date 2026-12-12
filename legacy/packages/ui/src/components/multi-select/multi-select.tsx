import { type AriaAttributes, memo, type ReactNode, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronsUpDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Command, type CommandOption } from '../command/command';
import { FilterChip } from '../filter-chip/filter-chip';
import { Popover } from '../popover/popover';
import { fieldSizeStyle, pickerTriggerStyle } from '../shared/field-style';

export interface MultiSelectProps
  extends Pick<
    AriaAttributes,
    'aria-describedby' | 'aria-invalid' | 'aria-label' | 'aria-labelledby'
  > {
  id?: string;
  label: string;
  options: readonly CommandOption[];
  value: readonly string[];
  onValueChange: (value: string[]) => void;
  variant?: 'field' | 'filter';
  size?: 'sm' | 'default';
  icon?: ReactNode;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearable?: boolean;
  maxDisplayCount?: number;
  disabled?: boolean;
}

function summarizeSelection(
  options: readonly CommandOption[],
  value: readonly string[],
  maxDisplayCount: number,
  separator: string,
  formatSummary: (visible: string, count: number) => string,
): string | undefined {
  if (value.length === 0) {
    return undefined;
  }
  const labelsByValue = new Map(options.map((option) => [option.value, option.label]));
  const selectedLabels = value.map((item) => labelsByValue.get(item) ?? item);
  if (selectedLabels.length <= maxDisplayCount) {
    return selectedLabels.join(separator);
  }
  const visible = selectedLabels.slice(0, Math.max(1, maxDisplayCount - 1)).join(separator);
  return formatSummary(visible, selectedLabels.length);
}

export const MultiSelect = memo(function MultiSelect({
  id,
  label,
  options,
  value,
  onValueChange,
  variant = 'field',
  size,
  icon,
  placeholder,
  searchPlaceholder,
  emptyText,
  clearable = true,
  maxDisplayCount = 2,
  disabled,
  ...aria
}: MultiSelectProps) {
  const t = useTranslator(uiMessages);
  const [open, setOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const resolvedSize = size ?? (variant === 'filter' ? 'sm' : 'default');

  const toggle = usePersistCallback((selectedValue: string) => {
    const exists = value.includes(selectedValue);
    const next = exists
      ? value.filter((item) => item !== selectedValue)
      : [...value, selectedValue];
    onValueChange(next);
  });

  const clear = usePersistCallback(() => {
    onValueChange([]);
  });

  const clearInPopover = usePersistCallback(() => {
    onValueChange([]);
    contentRef.current?.querySelector<HTMLInputElement>('[cmdk-input]')?.focus();
  });

  const summary = useMemo(
    () =>
      summarizeSelection(options, value, maxDisplayCount, t('listSeparator'), (visible, count) =>
        t('multiSelectSummary', { visible, count }),
      ),
    [options, value, maxDisplayCount, t],
  );

  const trigger =
    variant === 'filter' ? (
      <FilterChip
        id={id}
        label={label}
        summary={summary}
        icon={icon}
        size={resolvedSize}
        showChevron
        onClear={clearable ? clear : undefined}
        disabled={disabled}
        {...aria}
      />
    ) : (
      <button
        id={id}
        type="button"
        {...aria}
        disabled={disabled}
        data-slot="multi-select"
        className={cn(pickerTriggerStyle, fieldSizeStyle[resolvedSize])}
      >
        <span className={summary ? 'truncate' : 'truncate text-muted-foreground'}>
          {summary ?? placeholder ?? t('selectPlaceholder')}
        </span>
        <ChevronsUpDown aria-hidden="true" />
      </button>
    );

  return (
    <Popover label={label} open={open} onOpenChange={setOpen} padding="none" trigger={trigger}>
      <div
        ref={contentRef}
        className="w-[max(16rem,var(--radix-popover-trigger-width))] max-w-(--radix-popover-content-available-width)"
      >
        <Command
          label={label}
          options={options}
          selectedValues={value}
          onSelect={toggle}
          placeholder={searchPlaceholder}
          emptyText={emptyText}
          autoFocus
        />
        {clearable && value.length > 0 && (
          <div className="flex items-center justify-between ring-shadow-divider-top px-2 py-1.5">
            <span className="text-caption text-muted-foreground">
              {t('multiSelectCount', { count: value.length })}
            </span>
            <Button size="xs" variant="ghost" onClick={clearInPopover}>
              {t('multiSelectClear')}
            </Button>
          </div>
        )}
      </div>
    </Popover>
  );
});
