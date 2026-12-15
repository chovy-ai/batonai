import type {
  ComposerPreferences,
  ConversationResource,
  ConversationSummary,
  ConversationUsage,
  DelegationTask,
  FavoriteModelRef,
  Provider,
  ProviderModel,
  ProviderRuntime,
  Settings,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { ConversationViewMode, IConversationModel } from '../contract/conversation.interface';

export const DEFAULT_SETTINGS: Settings = {
  model: '',
  reasoningEffort: '',
  speed: '',
  permissionMode: 'default',
};

export class ConversationModel implements IConversationModel {
  mode: ConversationViewMode = 'empty';
  conversationId?: string = undefined;
  draftId?: string = undefined;
  summary?: ConversationSummary = undefined;
  provider: Provider = 'claude';
  cwd = '';
  settings: Settings = { ...DEFAULT_SETTINGS };
  providers: ProviderRuntime[] = [];
  models: ProviderModel[] = [];
  usage?: ConversationUsage = undefined;
  resources: ConversationResource[] = [];
  resourcesNextBefore?: number = undefined;
  composerPreferences?: ComposerPreferences = undefined;
  favoriteModels: FavoriteModelRef[] = [];
  subtasks: DelegationTask[] = [];
  loading = false;
  error?: string = undefined;

  constructor() {
    makeAutoObservable(this, {
      summary: observable.ref,
      settings: observable.ref,
      providers: observable.ref,
      models: observable.ref,
      usage: observable.ref,
      resources: observable.ref,
      composerPreferences: observable.ref,
      favoriteModels: observable.ref,
      subtasks: observable.shallow,
    });
  }

  get sessionKey(): string | undefined {
    if (this.mode === 'conversation' && this.conversationId) {
      return `conversation:${this.conversationId}`;
    }
    if (this.mode === 'draft' && this.draftId) {
      return `draft:${this.draftId}`;
    }
    return undefined;
  }

  get activeModel(): ProviderModel | undefined {
    return (
      this.models.find((item) => item.id === this.settings.model) ??
      this.models.find((item) => item.isDefault) ??
      this.models[0]
    );
  }

  get waitingSubtasks(): readonly DelegationTask[] {
    return this.subtasks.filter(
      (task) => task.status === 'waiting_approval' || task.status === 'waiting_answer',
    );
  }
}
