import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Select } from '../select/select';
import type { ComposerSelection } from './conversation-composer-types';

export const ComposerSetting = memo(function ComposerSetting({
  label,
  selection,
  readOnly,
  icon,
  optionIcon,
  compact = false,
}: {
  label: string;
  selection?: ComposerSelection;
  readOnly: boolean;
  icon?: ReactNode;
  optionIcon?: 'leading' | 'only';
  compact?: boolean;
}) {
  if (!selection) {
    return null;
  }
  const option = optionIcon
    ? selection.options.find(({ value }) => value === selection.value)
    : undefined;
  const iconOnlyOption = optionIcon === 'only' && option?.icon ? option : undefined;
  const labelOverride = selection.selectedLabel ?? option?.selectedLabel;
  const selectedLabel =
    compact && option ? (
      <span className="text-muted-foreground">{labelOverride ?? option.label}</span>
    ) : (
      labelOverride
    );

  return (
    <div
      className={cn(
        'min-w-0 max-w-full [&>[data-slot=select]]:text-caption [&>[data-slot=select]]:font-normal [&>[data-slot=select]]:text-muted-foreground [&>[data-slot=select]]:hover:text-foreground [&>[data-slot=select]]:aria-expanded:text-foreground',
        compact && 'mr-0.5 [&>[data-slot=select]]:pl-0',
      )}
    >
      <Select
        aria-label={iconOnlyOption ? `${label} ${iconOnlyOption.label}` : label}
        size="sm"
        appearance="toolbar"
        leadingIcon={
          optionIcon === 'leading' && option?.icon ? (
            <span aria-hidden="true" className="flex shrink-0 [&>svg]:size-4">
              {option.icon}
            </span>
          ) : (
            icon
          )
        }
        selectedIcon={iconOnlyOption?.icon}
        {...selection}
        selectedLabel={selectedLabel}
        disabled={readOnly || selection.disabled}
      />
    </div>
  );
});
