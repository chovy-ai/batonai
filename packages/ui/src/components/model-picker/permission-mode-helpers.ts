import type { KeyboardEvent } from 'react';
import type { PermissionModeChoice } from './session-settings-bar';

export interface PermissionModePickerLabels {
  readonly permissionMode: string;
  readonly permissionDefault: string;
  readonly permissionAuto: string;
  readonly permissionFullAccess: string;
  readonly permissionDefaultDesc?: string;
  readonly permissionAutoDesc?: string;
  readonly permissionFullAccessDesc?: string;
}

export const PERMISSION_MODES: readonly PermissionModeChoice[] = ['default', 'auto', 'full_access'];

const DEFAULT_ASK_DESC = 'Ask before commands and file changes.';
const DEFAULT_AUTO_DESC = 'Approve routine workspace edits and safe commands automatically.';
const DEFAULT_FULL_ACCESS_DESC = 'Allow commands and edits without prompts.';

export function getPermissionModeLabel(
  mode: PermissionModeChoice,
  labels: PermissionModePickerLabels,
): string {
  if (mode === 'auto') {
    return labels.permissionAuto;
  }
  if (mode === 'full_access') {
    return labels.permissionFullAccess;
  }
  return labels.permissionDefault;
}

export function getPermissionModeDescription(
  mode: PermissionModeChoice,
  labels: PermissionModePickerLabels,
  disabledModes?: Readonly<Partial<Record<PermissionModeChoice, string>>>,
): string {
  const disabledReason = disabledModes?.[mode];
  if (disabledReason) {
    return disabledReason;
  }
  if (mode === 'auto') {
    return labels.permissionAutoDesc ?? DEFAULT_AUTO_DESC;
  }
  if (mode === 'full_access') {
    return labels.permissionFullAccessDesc ?? DEFAULT_FULL_ACCESS_DESC;
  }
  return labels.permissionDefaultDesc ?? DEFAULT_ASK_DESC;
}

export function moveHorizontalRadioFocus(event: KeyboardEvent<HTMLDivElement>): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
    return;
  }
  const items = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
  );
  const index = items.indexOf(document.activeElement as HTMLElement);
  const next = items[index + (event.key === 'ArrowRight' ? 1 : -1)];
  if (index < 0 || !next) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  next.focus();
}
