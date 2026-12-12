import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { MenuGroupLabel } from '../menu/menu-group-label';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuRadioItemIndicator } from '../menu/menu-radio-item-indicator';
import { MenuSub } from '../menu/menu-sub';
import { MenuSubPopup } from '../menu/menu-sub-popup';
import { MenuSubTrigger } from '../menu/menu-sub-trigger';

export interface PullRequestFilterChoice {
  readonly value: string;
  readonly label: string;
}

export interface PullRequestFilterSubmenuProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly PullRequestFilterChoice[];
  readonly onChange: (value: string) => void;
}

export const PullRequestFilterSubmenu = memo(function PullRequestFilterSubmenu({
  label,
  value,
  options,
  onChange,
}: PullRequestFilterSubmenuProps) {
  const current = options.find((opt) => opt.value === value) ?? options[0];

  const handleValueChange = usePersistCallback((next: unknown) => {
    if (typeof next === 'string' && next !== value) {
      onChange(next);
    }
  });

  if (!current) {
    return null;
  }

  return (
    <MenuSub>
      <MenuSubTrigger>
        <span className="flex-1">{label}</span>
        <span className="min-w-0 max-w-28 truncate text-xs text-muted-foreground">
          {current.label}
        </span>
      </MenuSubTrigger>
      <MenuSubPopup>
        <MenuRadioGroup value={value} onValueChange={handleValueChange}>
          <MenuGroupLabel>{label}</MenuGroupLabel>
          {options.map((option) => (
            <MenuRadioItem key={option.value} value={option.value}>
              <span className="flex min-w-0 items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                <MenuRadioItemIndicator />
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuSubPopup>
    </MenuSub>
  );
});
