import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export type TimestampFormat = 'locale' | '12-hour' | '24-hour';
export type SidebarProjectSortOrder = 'updated_at' | 'name';
export type SidebarConversationSortOrder = 'updated_at' | 'created_at';
export type ChatWidthPreference = 'comfortable' | 'wide' | 'full';
export type HtmlPreviewWidthPreference = 'chat' | 'wide' | 'full';
export type ToolCallVisibilityPreference = 'show_all' | 'hide_successful' | 'hide_all' | 'zen';
export type SideThreadOpenTarget = 'panel' | 'main';
export type DiffLayoutPreference = 'unified' | 'split';
export type DiffColorSchemePreference = 'red-green' | 'blue-orange';

export interface UserPreferences {
  readonly timestampFormat: TimestampFormat;
  readonly sidebarProjectSortOrder: SidebarProjectSortOrder;
  readonly sidebarConversationSortOrder: SidebarConversationSortOrder;
  readonly confirmConversationArchive: boolean;
  readonly confirmConversationDelete: boolean;
  readonly appearanceContrast: number;
  readonly glassOpacity: number;
  readonly chatWidth: ChatWidthPreference;
  readonly htmlPreviewWidth: HtmlPreviewWidthPreference;
  readonly wordWrap: boolean;
  readonly fontFamilySans: string;
  readonly fontFamilyCode: string;
  readonly fontSizeInterface: number;
  readonly fontSizePrompt: number;
  readonly fontSizeCode: number;
  readonly fontSmoothing: boolean;
  readonly toolCallVisibility: ToolCallVisibilityPreference;
  readonly sideThreadOpenTarget: SideThreadOpenTarget;
  readonly diffLayout: DiffLayoutPreference;
  readonly diffIgnoreWhitespace: boolean;
  readonly diffFilesCollapsed: boolean;
  readonly diffColorScheme: DiffColorSchemePreference;
  readonly diffHideTestFiles: boolean;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  timestampFormat: 'locale',
  sidebarProjectSortOrder: 'updated_at',
  sidebarConversationSortOrder: 'updated_at',
  confirmConversationArchive: false,
  confirmConversationDelete: true,
  appearanceContrast: 100,
  glassOpacity: 80,
  chatWidth: 'comfortable',
  htmlPreviewWidth: 'chat',
  wordWrap: true,
  fontFamilySans: '',
  fontFamilyCode: '',
  fontSizeInterface: 16,
  fontSizePrompt: 14,
  fontSizeCode: 13,
  fontSmoothing: true,
  toolCallVisibility: 'show_all',
  sideThreadOpenTarget: 'panel',
  diffLayout: 'unified',
  diffIgnoreWhitespace: false,
  diffFilesCollapsed: false,
  diffColorScheme: 'red-green',
  diffHideTestFiles: false,
};

/**
 * Reads and persists desktop user preferences synchronously in the current profile storage.
 * Missing or malformed stored values fall back to defaults; storage write errors propagate.
 */
export interface IPreferencesDataService extends BrandedService {
  readPreferences(): UserPreferences;
  savePreferences(preferences: UserPreferences): void;
  resetPreferences(): UserPreferences;
}

export const IPreferencesDataService =
  createServiceId<IPreferencesDataService>()('preferencesDataService');
