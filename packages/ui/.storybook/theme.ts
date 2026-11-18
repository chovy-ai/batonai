/** Preview → manager request to change the theme global; handled in `manager.ts`. */
export const SET_THEME_EVENT = 'batonai/set-theme';

export const systemAppearance = window.matchMedia('(prefers-color-scheme: dark)');

export function getThemeMode(value: unknown) {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export type ThemeMode = ReturnType<typeof getThemeMode>;

export function applyTheme(mode: ThemeMode) {
  const theme = mode === 'system' ? (systemAppearance.matches ? 'dark' : 'light') : mode;
  document.documentElement.dataset.theme = theme;
  return theme;
}
