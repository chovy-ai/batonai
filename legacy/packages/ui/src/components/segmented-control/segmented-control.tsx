import { ToggleGroup } from 'radix-ui';
import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Tooltip } from '../tooltip/tooltip';

export interface SegmentOption {
  value: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps {
  label: string;
  value: string;
  options: readonly SegmentOption[];
  onValueChange: (value: string) => void;
  size?: 'default' | 'document' | 'icon';
  disabled?: boolean;
}

export const SegmentedControl = memo(function SegmentedControl({
  label,
  value,
  options,
  onValueChange,
  size = 'default',
  disabled,
}: SegmentedControlProps) {
  const change = usePersistCallback((next: string) => {
    if (next) {
      onValueChange(next);
    }
  });
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value}
      onValueChange={change}
      disabled={disabled}
      data-slot="segmented-control"
      className={cn(
        'inline-flex shrink-0 items-stretch rounded-md',
        size === 'document'
          ? 'rounded-(--baton-radius-tonal-control) bg-group ring-shadow'
          : 'bg-recessed ring-shadow-control',
        size === 'icon'
          ? 'h-6 gap-0 p-0.5'
          : size === 'document'
            ? 'h-7 w-24 gap-0.5 p-0.75'
            : 'h-7.5 w-full p-0.75',
      )}
    >
      {options.map((option) => {
        const item = (
          <ToggleGroup.Item
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            aria-label={option.label}
            className={cn(
              'flex min-w-0 flex-1 items-center justify-center rounded-(--baton-radius-project-compact) text-caption text-muted-foreground outline-none hover:text-foreground focus-visible:ring-shadow-control aria-checked:bg-raised aria-checked:font-semibold aria-checked:text-foreground aria-checked:ring-shadow-raised disabled:opacity-50',
              size === 'icon' ? 'w-5.75 [&>svg]:size-3' : 'px-2',
            )}
          >
            {option.icon}
            {size !== 'icon' && option.label}
          </ToggleGroup.Item>
        );
        return size === 'icon' ? (
          <Tooltip key={option.value} content={option.label}>
            {item}
          </Tooltip>
        ) : (
          item
        );
      })}
    </ToggleGroup.Root>
  );
});
