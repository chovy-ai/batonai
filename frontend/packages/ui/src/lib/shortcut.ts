export type ShortcutPlatform = 'mac' | 'windows';

export type ShortcutKey =
  | 'Mod'
  | 'Meta'
  | 'Ctrl'
  | 'Alt'
  | 'Shift'
  | 'Enter'
  | 'Esc'
  | 'Tab'
  | 'Space'
  | 'Backspace'
  | 'Delete'
  | 'ArrowUp'
  | 'ArrowDown'
  | 'ArrowLeft'
  | 'ArrowRight'
  | (string & {});

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    platform?: string;
  };
}

const macPattern = /mac|iphone|ipad|ipod/i;

/** Detects whether shortcuts should render with macOS symbols or Windows labels. */
export function detectShortcutPlatform(): ShortcutPlatform {
  if (typeof navigator === 'undefined') {
    return 'windows';
  }
  const nav = navigator as NavigatorWithUAData;
  const platform = nav.userAgentData?.platform || nav.platform || nav.userAgent || '';
  return macPattern.test(platform) ? 'mac' : 'windows';
}

/** Formats a single canonical shortcut key token for the target platform. */
export function formatShortcutKey(
  key: ShortcutKey,
  platform: ShortcutPlatform = detectShortcutPlatform(),
): string {
  const trimmed = key.trim();
  const normalized = trimmed.toLowerCase();
  const isMac = platform === 'mac';

  switch (normalized) {
    case 'mod':
    case 'cmdorctrl':
    case '$mod':
      return isMac ? '⌘' : 'Ctrl';
    case 'meta':
    case 'cmd':
    case 'command':
      return isMac ? '⌘' : 'Win';
    case 'ctrl':
    case 'control':
      return isMac ? '⌃' : 'Ctrl';
    case 'alt':
    case 'option':
      return isMac ? '⌥' : 'Alt';
    case 'shift':
      return isMac ? '⇧' : 'Shift';
    case 'enter':
    case 'return':
      return 'Enter';
    case 'esc':
    case 'escape':
      return 'Esc';
    case 'tab':
      return 'Tab';
    case 'space':
      return 'Space';
    case 'backspace':
      return isMac ? '⌫' : 'Backspace';
    case 'delete':
    case 'del':
      return isMac ? '⌦' : 'Del';
    case 'arrowup':
    case 'up':
      return '↑';
    case 'arrowdown':
    case 'down':
      return '↓';
    case 'arrowleft':
    case 'left':
      return '←';
    case 'arrowright':
    case 'right':
      return '→';
    default:
      return /^[a-z]$/.test(trimmed) ? trimmed.toUpperCase() : trimmed;
  }
}

/** Formats a sequence of shortcut keys into a human-readable platform string. */
export function formatShortcut(
  keys: readonly ShortcutKey[],
  platform: ShortcutPlatform = detectShortcutPlatform(),
): string {
  return keys
    .map((key) => formatShortcutKey(key, platform))
    .filter(Boolean)
    .join(' ');
}
