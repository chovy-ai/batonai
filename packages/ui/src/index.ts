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
export { useConversationListNavigation } from './hooks/use-conversation-list-navigation';
export { useConversationListSelection } from './hooks/use-conversation-list-selection';
export { useCopyFeedback } from './hooks/use-copy-feedback';
/** Stable callback for props passed to memo and observer children. */
export { usePersistCallback } from './hooks/use-persist-callback';
export { useI18n, useLocale, useTranslator } from './i18n/use-i18n';
export { conversationSearchText } from './lib/conversation-search-text';
export {
  detectShortcutPlatform,
  formatShortcut,
  formatShortcutKey,
  type ShortcutKey,
  type ShortcutPlatform,
} from './lib/shortcut';
export { registerScrollbarVisibility } from './scrollbar-visibility';
export {
  createThemeManager,
  DEFAULT_THEME_ACCENT,
  DEFAULT_THEME_MODE,
  initTheme,
  type ResolvedTheme,
  THEME_ACCENTS,
  THEME_MODES,
  type ThemeAccent,
  type ThemeManager,
  type ThemeMode,
  type ThemeSnapshot,
  themeManager,
  useTheme,
} from './theme/theme';
