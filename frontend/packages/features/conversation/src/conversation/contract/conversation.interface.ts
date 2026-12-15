import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  Answer,
  Attachment,
  ComposerPreferences,
  ConversationResource,
  ConversationSummary,
  ConversationUsage,
  DelegationStatus,
  DelegationTask,
  FavoriteModelRef,
  FileEdit,
  FolderProject,
  PermissionMode,
  Provider,
  ProviderModel,
  ProviderRuntime,
  Settings,
  WorkspaceDirectory,
  WorkspacePreview,
} from '@batonai/data-service';
import type { IComposerModel, IComposerService } from '../../composer';
import type {
  ConversationDraftItem,
  ConversationSearchResult,
  IConversationListModel,
  IConversationListService,
} from '../../conversation-list';
import type { ISessionModel, ISessionService, TimelineEntry } from '../../session';

export type {
  ConversationDraftItem,
  ConversationSearchResult,
  ConversationSummary,
  DelegationStatus,
  DelegationTask,
  IComposerModel,
  IComposerService,
  IConversationListModel,
  IConversationListService,
  ISessionModel,
  ISessionService,
  TimelineEntry,
};

export type ConversationViewMode = 'empty' | 'draft' | 'conversation';

export interface IConversationModel {
  readonly mode: ConversationViewMode;
  readonly conversationId?: string;
  readonly draftId?: string;
  readonly sessionKey?: string;
  readonly summary?: ConversationSummary;
  readonly provider: Provider;
  readonly cwd: string;
  readonly settings: Settings;
  readonly providers: readonly ProviderRuntime[];
  readonly models: readonly ProviderModel[];
  readonly activeModel?: ProviderModel;
  readonly usage?: ConversationUsage;
  readonly resources: readonly ConversationResource[];
  readonly resourcesNextBefore?: number;
  readonly composerPreferences?: ComposerPreferences;
  readonly favoriteModels: readonly FavoriteModelRef[];
  readonly subtasks: readonly DelegationTask[];
  readonly waitingSubtasks: readonly DelegationTask[];
  readonly loading: boolean;
  readonly error?: string;
}

export interface ConversationLineageLink {
  readonly id: string;
  readonly title: string;
  readonly relation: 'parent' | 'fork' | 'side';
}

export interface ConversationLineage {
  readonly parentConversation?: { readonly id: string; readonly title: string };
  readonly relatedConversations: readonly ConversationLineageLink[];
}

/** Manages the active conversation or draft page, model and permission settings, details resources, and subtasks. */
export interface IConversationService extends BrandedService {
  readonly model: IConversationModel;
  readonly list: IConversationListService;
  readonly sessions: ISessionService;
  readonly composers: IComposerService;
  start(): void;
  loadProviders(): Promise<void>;
  openConversation(conversationId: string): Promise<void>;
  openDraft(draftId: string, project?: Pick<FolderProject, 'path'>): Promise<void>;
  submitDraft(input: {
    text: string;
    attachments?: readonly Attachment[];
  }): Promise<ConversationSummary | undefined>;
  setProvider(provider: Provider): Promise<void>;
  setModel(modelId: string): Promise<void>;
  setReasoningEffort(effort: string): Promise<void>;
  setSpeed(tier: string): Promise<void>;
  setPermissionMode(mode: PermissionMode): Promise<void>;
  setDirectory(cwd: string): Promise<void>;
  rename(title: string): Promise<void>;
  fork(turnId?: string): Promise<ConversationSummary | undefined>;
  compact(): Promise<void>;
  refreshUsage(force?: boolean): Promise<void>;
  refreshResources(): Promise<void>;
  loadMoreResources(): Promise<void>;
  refreshSubtasks(): Promise<void>;
  getSubtaskStatus(targetId?: string): 'waiting' | 'running' | 'idle';
  deriveLineage(conversationId?: string, untitledFallback?: string): ConversationLineage;
  stopBackgroundTasks(): Promise<void>;
  toggleFavoriteModel(provider: Provider, modelId: string): void;
  answerSubtaskApproval(
    taskId: string,
    interactionId: string,
    status: 'approved' | 'declined',
    scope?: 'once' | 'session' | 'root_session',
  ): Promise<void>;
  answerSubtaskQuestion(taskId: string, interactionId: string, answer: Answer): Promise<void>;
  listWorkspaceDirectory(
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspaceDirectory>;
  readWorkspaceFile(
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspacePreview>;
  readChange(seq: number, index: number, signal?: AbortSignal): Promise<FileEdit>;
  loadChangeDiff(itemId: string, changeIndex: number): Promise<void>;
  createSideChat(quote?: string): Promise<ConversationSummary | undefined>;
  deleteSideConversation(conversationId: string): Promise<void>;
  openEmbeddedSession(targetId: string): Promise<string>;
  closeEmbeddedSession(targetId: string): void;
  addSideChatToMainDraft(targetId: string, title: string): void;
}

export const IConversationService = createServiceId<IConversationService>()('conversationService');
