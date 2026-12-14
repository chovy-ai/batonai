import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import { z } from 'zod';
import {
  DEFAULT_USER_PREFERENCES,
  type IPreferencesDataService,
  type UserPreferences,
} from '../contract/preferences-data.interface';

const PREFERENCES_STORAGE_KEY = 'batonai.preferences.v1';

const userPreferencesPatchSchema = z.object({
  timestampFormat: z.enum(['locale', '12-hour', '24-hour']).optional(),
  sidebarProjectSortOrder: z.enum(['updated_at', 'name']).optional(),
  sidebarConversationSortOrder: z.enum(['updated_at', 'created_at']).optional(),
  confirmConversationArchive: z.boolean().optional(),
  confirmConversationDelete: z.boolean().optional(),
  appearanceContrast: z.number().int().min(50).max(200).optional(),
  glassOpacity: z.number().int().min(40).max(100).optional(),
  chatWidth: z.enum(['comfortable', 'wide', 'full']).optional(),
  htmlPreviewWidth: z.enum(['chat', 'wide', 'full']).optional(),
  wordWrap: z.boolean().optional(),
  fontFamilySans: z.string().max(200).optional(),
  fontFamilyCode: z.string().max(200).optional(),
  fontSizeInterface: z.number().int().min(12).max(20).optional(),
  fontSizePrompt: z.number().int().min(12).max(20).optional(),
  fontSizeCode: z.number().int().min(10).max(18).optional(),
  fontSmoothing: z.boolean().optional(),
  toolCallVisibility: z.enum(['show_all', 'hide_successful', 'hide_all', 'zen']).optional(),
  sideThreadOpenTarget: z.enum(['panel', 'main']).optional(),
  diffLayout: z.enum(['unified', 'split']).optional(),
  diffIgnoreWhitespace: z.boolean().optional(),
  diffFilesCollapsed: z.boolean().optional(),
  diffColorScheme: z.enum(['red-green', 'blue-orange']).optional(),
  diffHideTestFiles: z.boolean().optional(),
});

const userPreferencesSchema = z.object({
  timestampFormat: z.enum(['locale', '12-hour', '24-hour']),
  sidebarProjectSortOrder: z.enum(['updated_at', 'name']),
  sidebarConversationSortOrder: z.enum(['updated_at', 'created_at']),
  confirmConversationArchive: z.boolean(),
  confirmConversationDelete: z.boolean(),
  appearanceContrast: z.number().int().min(50).max(200),
  glassOpacity: z.number().int().min(40).max(100),
  chatWidth: z.enum(['comfortable', 'wide', 'full']),
  htmlPreviewWidth: z.enum(['chat', 'wide', 'full']),
  wordWrap: z.boolean(),
  fontFamilySans: z.string().max(200),
  fontFamilyCode: z.string().max(200),
  fontSizeInterface: z.number().int().min(12).max(20),
  fontSizePrompt: z.number().int().min(12).max(20),
  fontSizeCode: z.number().int().min(10).max(18),
  fontSmoothing: z.boolean(),
  toolCallVisibility: z.enum(['show_all', 'hide_successful', 'hide_all', 'zen']),
  sideThreadOpenTarget: z.enum(['panel', 'main']),
  diffLayout: z.enum(['unified', 'split']),
  diffIgnoreWhitespace: z.boolean(),
  diffFilesCollapsed: z.boolean(),
  diffColorScheme: z.enum(['red-green', 'blue-orange']),
  diffHideTestFiles: z.boolean(),
});

export class PreferencesDataService extends Disposable implements IPreferencesDataService {
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly storage: IAppStorageService) {
    super();
  }

  readPreferences(): UserPreferences {
    const raw = this.storage.read(PREFERENCES_STORAGE_KEY);
    if (raw === null) {
      return DEFAULT_USER_PREFERENCES;
    }
    try {
      const parsed = userPreferencesPatchSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        return DEFAULT_USER_PREFERENCES;
      }
      return {
        ...DEFAULT_USER_PREFERENCES,
        ...parsed.data,
      };
    } catch {
      return DEFAULT_USER_PREFERENCES;
    }
  }

  savePreferences(preferences: UserPreferences): void {
    const validated = userPreferencesSchema.parse(preferences);
    this.storage.write(PREFERENCES_STORAGE_KEY, JSON.stringify(validated));
  }

  resetPreferences(): UserPreferences {
    this.storage.remove(PREFERENCES_STORAGE_KEY);
    return DEFAULT_USER_PREFERENCES;
  }
}
