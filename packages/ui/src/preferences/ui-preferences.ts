export type UiTimestampFormat = 'locale' | '12-hour' | '24-hour';

export interface UiAppearancePreferences {
  readonly appearanceContrast: number;
  readonly glassOpacity: number;
  readonly chatWidth: 'comfortable' | 'wide' | 'full';
  readonly htmlPreviewWidth: 'chat' | 'wide' | 'full';
  readonly wordWrap: boolean;
  readonly fontFamilySans: string;
  readonly fontFamilyCode: string;
  readonly fontSizeInterface: number;
  readonly fontSizePrompt: number;
  readonly fontSizeCode: number;
  readonly fontSmoothing: boolean;
  readonly diffColorScheme: 'red-green' | 'blue-orange';
}

const DEFAULT_SANS_STACK =
  '-apple-system, BlinkMacSystemFont, "Inter Variable", "Segoe UI", system-ui, sans-serif';
const DEFAULT_CODE_STACK =
  '"SF Mono", "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace';

let activeTimestampFormat: UiTimestampFormat = 'locale';

export function getTimestampFormat(): UiTimestampFormat {
  return activeTimestampFormat;
}

export function setTimestampFormat(format: UiTimestampFormat): void {
  activeTimestampFormat = format;
}

function quoteFontFamilyName(name: string): string {
  const bare = name.trim();
  if (bare.length === 0) {
    return '';
  }
  if (/^(['"]).*\1$/.test(bare) || /^[a-zA-Z][a-zA-Z0-9-]*$/.test(bare)) {
    return bare;
  }
  return `"${bare.replaceAll('"', '')}"`;
}

function buildFontStack(custom: string, fallback: string): string | null {
  const families = custom
    .split(',')
    .map(quoteFontFamilyName)
    .filter((entry) => entry.length > 0);
  return families.length > 0 ? `${families.join(', ')}, ${fallback}` : null;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Applies appearance, typography, contrast, glass, and diff color preferences to the root element. */
export function applyUiPreferences(
  root: HTMLElement | null | undefined,
  preferences: UiAppearancePreferences,
): void {
  if (!root) {
    return;
  }
  if (preferences.chatWidth === 'comfortable') {
    delete root.dataset.chatWidth;
  } else {
    root.dataset.chatWidth = preferences.chatWidth;
  }
  if (preferences.htmlPreviewWidth === 'chat') {
    delete root.dataset.htmlPreviewWidth;
  } else {
    root.dataset.htmlPreviewWidth = preferences.htmlPreviewWidth;
  }
  if (preferences.diffColorScheme === 'red-green') {
    delete root.dataset.diffColorScheme;
  } else {
    root.dataset.diffColorScheme = preferences.diffColorScheme;
  }
  if (preferences.wordWrap) {
    delete root.dataset.wordWrap;
  } else {
    root.dataset.wordWrap = 'off';
  }

  const contrast = clampInt(preferences.appearanceContrast, 50, 200, 100);
  if (contrast === 100) {
    delete root.dataset.appearanceContrast;
  } else {
    root.dataset.appearanceContrast = 'adjusted';
  }
  root.style.setProperty('--baton-appearance-contrast-base', `${Math.min(contrast, 100)}%`);
  root.style.setProperty('--baton-appearance-contrast-boost', `${Math.max(contrast - 100, 0)}%`);
  root.style.setProperty(
    '--baton-appearance-contrast-border-boost',
    `${Math.max(contrast - 100, 0) / 4}%`,
  );

  const glassOpacity = clampInt(preferences.glassOpacity, 40, 100, 80);
  root.style.setProperty('--baton-glass-opacity', `${glassOpacity}%`);
  if (glassOpacity === 100) {
    root.style.setProperty('--baton-glass-blur', '0px');
  } else {
    root.style.removeProperty('--baton-glass-blur');
  }

  const sansStack = buildFontStack(preferences.fontFamilySans, DEFAULT_SANS_STACK);
  if (sansStack) {
    root.style.setProperty('--font-sans', sansStack);
  } else {
    root.style.removeProperty('--font-sans');
  }
  const codeStack = buildFontStack(preferences.fontFamilyCode, DEFAULT_CODE_STACK);
  if (codeStack) {
    root.style.setProperty('--font-mono', codeStack);
  } else {
    root.style.removeProperty('--font-mono');
  }

  const sizeInterface = clampInt(preferences.fontSizeInterface, 12, 20, 16);
  const sizePrompt = clampInt(preferences.fontSizePrompt, 12, 20, 14);
  const sizeCode = clampInt(preferences.fontSizeCode, 10, 18, 13);
  root.style.fontSize = `${sizeInterface}px`;
  root.style.setProperty('--baton-font-size-prompt', `${sizePrompt}px`);
  root.style.setProperty('--baton-font-size-code', `${sizeCode}px`);
  root.style.setProperty('--diffs-font-size', `${sizeCode}px`);

  if (preferences.fontSmoothing) {
    root.style.setProperty('-webkit-font-smoothing', 'antialiased');
  } else {
    root.style.removeProperty('-webkit-font-smoothing');
  }
}
