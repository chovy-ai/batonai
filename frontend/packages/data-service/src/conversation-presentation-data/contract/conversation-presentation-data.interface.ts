import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  Provider,
  Settings,
} from '../../agent-conversation-data/contract/agent-conversation-data.interface';

export type ModelPreference = Pick<Settings, 'model' | 'reasoningEffort' | 'serviceTier'>;
export interface ModelPreferences {
  readonly lastProvider?: Provider;
  readonly byProvider: Readonly<Partial<Record<Provider, ModelPreference>>>;
}

export interface FavoriteModelRef {
  readonly provider: Provider;
  readonly modelId: string;
}

export type SideTab =
  | { readonly kind: 'resources' | 'sides'; readonly key: string }
  | { readonly kind: 'changes'; readonly key: string; readonly path?: string }
  | { readonly kind: 'side'; readonly key: string; readonly conversationId: string }
  | {
      readonly kind: 'attachment';
      readonly key: string;
      readonly fileId: string;
      readonly name: string;
    }
  | { readonly kind: 'web'; readonly key: string; readonly url: string }
  | {
      readonly kind: 'folder' | 'file';
      readonly key: string;
      readonly root: string;
      readonly grantId?: string;
      readonly path: string;
      readonly line?: number;
    };

export interface SideLayout {
  readonly open: boolean;
  readonly expanded?: boolean;
  readonly active?: string;
  readonly tabs: readonly SideTab[];
}

export interface ComposerPreferences {
  readonly sendShortcut: 'modifier_enter' | 'enter' | 'single_line_enter';
  readonly runningAction: 'steer' | 'queue';
}

export type SidebarSectionExpansion = Readonly<
  Partial<Record<'completed' | 'working' | 'archived', boolean>>
>;

/** Saves presentation preferences in the current desktop profile. Reads and writes are synchronous. */
export interface IConversationPresentationDataService extends BrandedService {
  readComposerPreferences(): ComposerPreferences;
  saveComposerPreferences(preferences: ComposerPreferences): void;
  readHiddenProjects(): readonly string[];
  saveHiddenProjects(ids: readonly string[]): void;
  readPinnedProjects(): readonly string[];
  savePinnedProjects(ids: readonly string[]): void;
  readSidebarSections(): SidebarSectionExpansion;
  saveSidebarSections(expansion: SidebarSectionExpansion): void;
  readModels(): ModelPreferences;
  saveModels(preferences: ModelPreferences): void;
  readFavoriteModels(): readonly FavoriteModelRef[];
  saveFavoriteModels(favorites: readonly FavoriteModelRef[]): void;
  readSideLayout(id: string): SideLayout | undefined;
  saveSideLayout(id: string, layout?: SideLayout): void;
}
export const IConversationPresentationDataService =
  createServiceId<IConversationPresentationDataService>()('conversationPresentationDataService');
