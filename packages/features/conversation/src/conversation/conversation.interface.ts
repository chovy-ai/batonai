import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  Answer,
  ConversationResource,
  ConversationSummary,
  ConversationUsage,
  DelegationTask,
  FileRef,
  FolderProject,
  PathRef,
  PermissionMode,
  Provider,
  ProviderModel,
  ProviderRuntime,
  Settings,
} from '@batonai/data-service';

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
  readonly subtasks: readonly DelegationTask[];
  readonly waitingSubtasks: readonly DelegationTask[];
  readonly loading: boolean;
  readonly error?: string;
}

/** Manages the active conversation or draft page, model and permission settings, details resources, and subtasks. */
export interface IConversationService extends BrandedService {
  readonly model: IConversationModel;
  loadProviders(): Promise<void>;
  openConversation(conversationId: string): Promise<void>;
  openDraft(draftId: string, project?: Pick<FolderProject, 'path'>): Promise<void>;
  submitDraft(input: {
    text: string;
    files?: readonly FileRef[];
    paths?: readonly PathRef[];
  }): Promise<ConversationSummary | undefined>;
  setProvider(provider: Provider): Promise<void>;
  setModel(modelId: string): Promise<void>;
  setReasoningEffort(effort: string): Promise<void>;
  setServiceTier(tier: string): Promise<void>;
  setPermissionMode(mode: PermissionMode): Promise<void>;
  setDirectory(cwd: string): Promise<void>;
  rename(title: string): Promise<void>;
  fork(turnId?: string): Promise<ConversationSummary | undefined>;
  compact(): Promise<void>;
  refreshUsage(force?: boolean): Promise<void>;
  refreshResources(): Promise<void>;
  refreshSubtasks(): Promise<void>;
  answerSubtaskApproval(
    taskId: string,
    interactionId: string,
    status: 'approved' | 'declined',
    scope?: 'once' | 'session' | 'parent_session',
  ): Promise<void>;
  answerSubtaskQuestion(taskId: string, interactionId: string, answer: Answer): Promise<void>;
}

export const IConversationService = createServiceId<IConversationService>()('conversationService');
