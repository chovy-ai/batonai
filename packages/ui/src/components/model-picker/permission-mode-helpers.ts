import type { PermissionModePickerLabels } from './permission-mode-picker';
import type { PermissionModeChoice } from './session-settings-bar';

export const PERMISSION_MODES: readonly PermissionModeChoice[] = ['default', 'auto', 'full_access'];

const DEFAULT_ASK_DESC =
  'Ask for confirmation before running commands or modifying files outside safe defaults.';
const DEFAULT_AUTO_DESC =
  'Automatically approve workspace edits and standard commands within the active project.';
const DEFAULT_FULL_ACCESS_DESC =
  'Allow unrestricted command execution and filesystem access without confirmation.';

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
): string {
  if (mode === 'auto') {
    return labels.permissionAutoDesc ?? DEFAULT_AUTO_DESC;
  }
  if (mode === 'full_access') {
    return labels.permissionFullAccessDesc ?? DEFAULT_FULL_ACCESS_DESC;
  }
  return labels.permissionDefaultDesc ?? DEFAULT_ASK_DESC;
}
