import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, ChevronDown, Shield } from '../../icons';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuTrigger } from '../menu/menu-trigger';
import type { PermissionModeChoice } from './session-settings-bar';

export interface PermissionModePickerLabels {
  readonly permissionMode: string;
  readonly permissionDefault: string;
  readonly permissionAuto: string;
  readonly permissionFullAccess: string;
}

export interface PermissionModePickerProps {
  readonly value: PermissionModeChoice;
  readonly disabled?: boolean;
  readonly labels: PermissionModePickerLabels;
  readonly onChange: (mode: PermissionModeChoice) => void;
}

const PERMISSION_MODES: readonly PermissionModeChoice[] = ['default', 'auto', 'full_access'];

export const PermissionModePicker = memo(function PermissionModePicker({
  value,
  disabled = false,
  labels,
  onChange,
}: PermissionModePickerProps) {
  const handleSelect = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const mode = event.currentTarget.dataset.permissionMode as PermissionModeChoice | undefined;
    if (mode) {
      onChange(mode);
    }
  });

  const labelFor = (mode: PermissionModeChoice) => {
    if (mode === 'auto') {
      return labels.permissionAuto;
    }
    if (mode === 'full_access') {
      return labels.permissionFullAccess;
    }
    return labels.permissionDefault;
  };

  return (
    <Menu>
      <MenuTrigger
        render={
          <button
            type="button"
            disabled={disabled}
            aria-label={labels.permissionMode}
            className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
          >
            <Shield className="size-3.5 shrink-0 opacity-75" aria-hidden />
            <span className="truncate">{labelFor(value)}</span>
            <ChevronDown className="size-3 shrink-0 opacity-60" aria-hidden />
          </button>
        }
      />
      <MenuPopup align="end" side="top">
        {PERMISSION_MODES.map((mode) => (
          <MenuItem key={mode} data-permission-mode={mode} onClick={handleSelect}>
            <span className="flex-1">{labelFor(mode)}</span>
            {value === mode ? <Check className="size-3.5" aria-hidden /> : null}
          </MenuItem>
        ))}
      </MenuPopup>
    </Menu>
  );
});
