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
}: {
  label: string;
  selection?: ComposerSelection;
  readOnly: boolean;
  icon?: ReactNode;
  optionIcon?: 'leading' | 'only';
}) {
  if (!selection) {
    return null;
  }
  const option = optionIcon
    ? selection.options.find(({ value }) => value === selection.value)
    : undefined;
  const iconOnlyOption = optionIcon === 'only' && option?.icon ? option : undefined;
  const selectedLabel =
    optionIcon === 'leading' && option ? (
      <span className="text-muted-foreground">{selection.selectedLabel ?? option.label}</span>
    ) : (
      selection.selectedLabel
    );

  return (
    <div
      className={cn(
        'min-w-0 max-w-full',
        optionIcon === 'leading' && 'mr-0.5 [&>[data-slot=select]]:pl-0',
      )}
    >
      <Select
        aria-label={iconOnlyOption ? `${label} ${iconOnlyOption.label}` : label}
        size="sm"
        appearance="toolbar"
        leadingIcon={optionIcon === 'leading' ? (option?.icon ?? icon) : icon}
        selectedIcon={iconOnlyOption?.icon}
        {...selection}
        selectedLabel={selectedLabel}
        disabled={readOnly || selection.disabled}
      />
    </div>
  );
});
