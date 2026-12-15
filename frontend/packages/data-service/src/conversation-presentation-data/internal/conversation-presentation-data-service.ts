import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import { z } from 'zod';
import type {
  ComposerPreferences,
  FavoriteModelRef,
  IConversationPresentationDataService,
  ModelPreferences,
  SidebarSectionExpansion,
  SideLayout,
} from '../contract/conversation-presentation-data.interface';

const provider = z.enum(['codex', 'claude', 'antigravity']);
const modelPreference = z.object({
  model: z.string().default(''),
  reasoningEffort: z.string().default(''),
  speed: z.string().default(''),
});
const preferences = z.object({
  lastProvider: provider.optional(),
  byProvider: z.partialRecord(provider, modelPreference),
});
const favoriteModelsKey = 'conversation-favorite-models:v1';
const favoriteModelsSchema = z.array(
  z.object({
    provider,
    modelId: z.string(),
  }),
);
const composerPreferencesKey = 'conversation-composer-preferences:v1';
const composerPreferences = z.object({
  sendShortcut: z.enum(['modifier_enter', 'enter', 'single_line_enter']),
  runningAction: z.enum(['steer', 'queue']),
});
const sidebarSections = z.partialRecord(z.enum(['completed', 'working', 'archived']), z.boolean());
const key = z.string();
const layout = z.object({
  open: z.boolean(),
  expanded: z.boolean().optional(),
  active: key.optional(),
  tabs: z.array(
    z.discriminatedUnion('kind', [
      z.object({ kind: z.enum(['resources', 'sides']), key }),
      z.object({ kind: z.literal('changes'), key, path: z.string().optional() }),
      z.object({ kind: z.literal('side'), key, conversationId: z.string() }),
      z.object({ kind: z.literal('attachment'), key, fileId: z.string(), name: z.string() }),
      z.object({ kind: z.literal('web'), key, url: z.string().url() }),
      z.object({
        kind: z.enum(['folder', 'file']),
        key,
        root: z.string(),
        grantId: z.string().optional(),
        path: z.string(),
        line: z.number().int().positive().optional(),
      }),
    ]),
  ),
});

export class ConversationPresentationDataService
  extends Disposable
  implements IConversationPresentationDataService
{
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly storage: IAppStorageService) {
    super();
  }

  readComposerPreferences(): ComposerPreferences {
    const value = this.storage.read(composerPreferencesKey);
    return value === null
      ? { sendShortcut: 'modifier_enter', runningAction: 'steer' }
      : composerPreferences.parse(JSON.parse(value));
  }

  saveComposerPreferences(value: ComposerPreferences): void {
    this.storage.write(composerPreferencesKey, JSON.stringify(value));
  }

  readHiddenProjects(): readonly string[] {
    const value = this.storage.read('conversation-hidden-projects:v1');
    return value === null ? [] : z.array(z.string()).parse(JSON.parse(value));
  }

  saveHiddenProjects(ids: readonly string[]): void {
    this.storage.write('conversation-hidden-projects:v1', JSON.stringify(ids));
  }

  readPinnedProjects(): readonly string[] {
    const value = this.storage.read('conversation-pinned-projects:v1');
    return value === null ? [] : z.array(z.string()).parse(JSON.parse(value));
  }

  savePinnedProjects(ids: readonly string[]): void {
    this.storage.write('conversation-pinned-projects:v1', JSON.stringify(ids));
  }

  readSidebarSections(): SidebarSectionExpansion {
    const value = this.storage.read('conversation-sidebar-sections:v1');
    return value === null ? {} : sidebarSections.parse(JSON.parse(value));
  }

  saveSidebarSections(expansion: SidebarSectionExpansion): void {
    this.storage.write('conversation-sidebar-sections:v1', JSON.stringify(expansion));
  }

  readModels(): ModelPreferences {
    const value = this.storage.read('conversation-model-preferences:v1');
    return value === null ? { byProvider: {} } : preferences.parse(JSON.parse(value));
  }

  saveModels(value: ModelPreferences): void {
    this.storage.write('conversation-model-preferences:v1', JSON.stringify(value));
  }

  readFavoriteModels(): readonly FavoriteModelRef[] {
    const value = this.storage.read(favoriteModelsKey);
    return value === null ? [] : favoriteModelsSchema.parse(JSON.parse(value));
  }

  saveFavoriteModels(favorites: readonly FavoriteModelRef[]): void {
    this.storage.write(favoriteModelsKey, JSON.stringify(favorites));
  }

  readSideLayout(id: string): SideLayout | undefined {
    const value = this.storage.read(`conversation-side-layout:v1:${id}`);
    return value === null ? undefined : layout.parse(JSON.parse(value));
  }

  saveSideLayout(id: string, value?: SideLayout): void {
    const key = `conversation-side-layout:v1:${id}`;
    if (value) {
      this.storage.write(key, JSON.stringify(value));
    } else {
      this.storage.remove(key);
    }
  }
}
