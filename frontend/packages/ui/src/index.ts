export {
  DEFAULT_LOCALE,
  defineMessages,
  i18n,
  initLocale,
  type Locale,
  type LocaleDescriptor,
  type MessageParams,
  type ScopedTranslator,
  SUPPORTED_LOCALES,
} from '@batonai/bedrock/i18n';
export { formatQuestionChoice } from './format';
/** Stable callback for props passed to memo and observer children. */
export {
  DRAFT_HERO_TRANSITION_ANIMATION_ID,
  DRAFT_HERO_TRANSITION_DURATION_MS,
  DRAFT_HERO_TRANSITION_EASING,
  useDraftHeroLayoutTransition,
} from './hooks/use-draft-hero-layout-transition';
export {
  type PanelInlineSizeOptions,
  type PanelInlineSizeResult,
  type PanelResizeHandlers,
  RIGHT_PANEL_WIDTH_VAR,
  usePanelInlineSize,
} from './hooks/use-panel-inline-size';
export { usePersistCallback } from './hooks/use-persist-callback';
export { useTallEnoughToFold } from './hooks/use-tall-enough-to-fold';
export { useI18n, useLocale, useTranslator } from './i18n/use-i18n';
export { cn } from './lib/cn';
export {
  detectShortcutPlatform,
  formatShortcut,
  formatShortcutKey,
  type ShortcutKey,
  type ShortcutPlatform,
} from './lib/shortcut';
export {
  applyUiPreferences,
  getTimestampFormat,
  setTimestampFormat,
  type UiAppearancePreferences,
  type UiTimestampFormat,
} from './preferences/ui-preferences';
export {
  createThemeManager,
  DEFAULT_THEME_MODE,
  initTheme,
  type ResolvedTheme,
  THEME_MODES,
  type ThemeManager,
  type ThemeMode,
  type ThemeSnapshot,
  themeManager,
  useTheme,
} from './theme/theme';
