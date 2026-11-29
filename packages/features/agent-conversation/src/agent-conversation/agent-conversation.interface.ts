import type { ISessionModel, NavigationResult } from '@batonai/session-base';

export type {
  IInteractionModel,
  IItemModel,
  IMessageModel,
  IPendingMessageModel,
  ITurnModel,
  NavigationPage,
  NavigationResult,
  SyncState,
  TurnRow,
} from '@batonai/session-base';

import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { Event } from '@batonai/bedrock/event';
import type {
  Answer,
  CompletionPosition,
  ConversationReference,
  ConversationResource,
  ConversationSummary,
  ConversationUsage,
  CreateSideConversationInput,
  FileEdit,
  FolderProject,
  ItemStatus,
  NativeImportCandidate,
  NativeImportOutcome,
  Provider,
  ProviderModel,
  ProviderRuntime,
  Settings,
  SidebarSectionExpansion,
  SideLayout,
  SideTab,
  TurnNavigationQuery,
  WorkspaceDirectory,
  WorkspacePreview,
} from '@batonai/data-service';
import type {
  PreviewArea,
  PreviewContent,
  WebPreviewCommand,
} from '@batonai/infra/host-web-preview';
import type { IComposerModel } from '../composer/composer.interface';

export {
  type ProjectedItem,
  projectTurnRows,
  type TurnEntry,
} from '@batonai/session-base';
export { sentAttachmentKind } from '../common/pasted-attachment';
export type { IComposerModel } from '../composer/composer.interface';
export type {
  CompletionPosition,
  ConversationReference,
  CreateSideConversationInput,
  PreviewArea,
  PreviewContent,
  SideTab,
  TurnNavigationQuery,
  WorkspacePreview,
};

export type WorkspaceResource<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly value: T }
  | { readonly status: 'error'; readonly error: ConversationError };

export function workspaceResourceKey(path: string, grantId?: string): string {
  return grantId ? JSON.stringify([grantId, path]) : path;
}

export interface IConversationWorkspaceModel {
  readonly directories: ReadonlyMap<string, WorkspaceResource<WorkspaceDirectory>>;
  readonly files: ReadonlyMap<string, WorkspaceResource<WorkspacePreview>>;
}

export interface IConversationResourcesModel {
  readonly incomplete: boolean;
  readonly entries: readonly ConversationResource[];
  readonly changes: ReadonlyMap<string, WorkspaceResource<FileEdit>>;
  readonly loading: boolean;
  readonly nextBefore?: number;
  readonly error?: ConversationError;
}

export interface ConversationUsageState {
  readonly data?: ConversationUsage;
  readonly loading: boolean;
  readonly error?: ConversationError;
}

export interface IConversationImportModel {
  readonly provider: Provider;
  readonly candidates: readonly NativeImportCandidate[];
  readonly nextCursor?: string;
  readonly selected: ReadonlySet<string>;
  readonly outcomes: readonly NativeImportOutcome[];
  readonly loading: boolean;
  readonly importing: boolean;
  readonly error?: ConversationError;
  readonly cancelled: boolean;
}

export interface ConversationError {
  readonly code?: number;
  readonly message: string;
  readonly traceId?: string;
}

export interface IConversationListModel {
  readonly projects: readonly FolderProject[];
  readonly hiddenProjects: readonly FolderProject[];
  readonly pinnedProjectIds: readonly string[];
  readonly referenceConversations: readonly ConversationSummary[];
  readonly summaries: ReadonlyMap<string, ConversationSummary>;
  readonly deleted: ReadonlyMap<string, number>;
  readonly listSeq: number;
  readonly status: 'loading' | 'ready' | 'error';
  readonly error?: ConversationError;
  readonly ids: readonly string[];
  readonly defaultDirectory: string | undefined;
  readonly sections: readonly ConversationSection[];
  readonly sectionExpansion: SidebarSectionExpansion;
}

export interface ConversationSection {
  readonly kind: keyof SidebarSectionExpansion;
  readonly groups: readonly ConversationGroup[];
  readonly hasPendingInteraction: boolean;
}

export interface ConversationGroup {
  readonly project: FolderProject;
  readonly conversationIds: readonly string[];
}

export interface IConversationModel extends ISessionModel {
  readonly summary?: ConversationSummary;
  readonly settings: Settings;
  readonly delegationSources: ReadonlyMap<string, string>;
}

/** Card state of a delegation: the item's status, or "pending" while its conversation waits for you. */
export type DelegationStatus = 'running' | 'pending' | 'completed' | 'failed' | 'interrupted';

export function delegationStatus(
  status: ItemStatus,
  child: ConversationSummary | undefined,
): DelegationStatus {
  switch (status) {
    case 'in_progress':
      return child?.pendingInteractionCount ? 'pending' : 'running';
    case 'completed':
    case 'failed':
      return status;
    case 'cancelled':
    case 'declined':
      return 'interrupted';
  }
}

export interface INewConversationModel {
  readonly key: string;
  readonly provider: Provider;
  readonly cwd: string;
  readonly creating: boolean;
  readonly uncertain: boolean;
  readonly sidePending: boolean;
  readonly conversationId?: string;
  readonly firstText?: string;
  readonly error?: ConversationError;
}

export type LoadState = 'idle' | 'loading' | 'ready' | 'error';
export interface IProviderCatalogModel {
  readonly providers: readonly ProviderRuntime[];
  readonly models: ReadonlyMap<Provider, readonly ProviderModel[]>;
  readonly providersStatus: LoadState;
  readonly modelStatuses: ReadonlyMap<Provider, LoadState>;
  readonly providersError?: ConversationError;
  readonly modelErrors: ReadonlyMap<Provider, ConversationError>;
}

export type ConversationImageState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly url: string; readonly mimeType?: string }
  | { readonly status: 'error'; readonly error: ConversationError };

/** Provides observable conversations and commands. Callers release holds from open and holdImage. */
export interface IAgentConversationService extends BrandedService {
  readonly list: IConversationListModel;
  readonly providers: IProviderCatalogModel;
  readonly nativeHistory: IConversationImportModel;
  restoreModelPreferences(): void;
  loadNativeHistory(older?: boolean): void;
  selectHistoryProvider(provider: Provider): void;
  selectHistoryEntry(id: string, checked: boolean): void;
  importHistory(projectId: string): Promise<void>;
  cancelHistoryImport(): void;
  startListSync(): void;
  image(fileId: string): ConversationImageState | undefined;
  holdImage(fileId: string): IDisposable;
  retryImage(fileId: string): void;
  retryList(): void;
  readonly onDidCreateConversation: Event<[key: string, conversationId: string]>;
  readonly onDidDeleteConversation: Event<[conversationId: string]>;
  conversation(id: string): IConversationModel | undefined;
  isMissing(id: string): boolean;
  open(id: string): IDisposable;
  loadOlder(id: string): Promise<void>;
  readTurnNavigation(id: string, query: TurnNavigationQuery): Promise<NavigationResult | undefined>;
  workspace(id: string): IConversationWorkspaceModel | undefined;
  resources(id: string): IConversationResourcesModel | undefined;
  loadResources(id: string, older?: boolean): void;
  usage(provider: Provider, conversationId: string): ConversationUsageState | undefined;
  loadUsage(provider: Provider, conversationId: string, force?: boolean): void;
  previewChange(id: string, seq: number, index: number): void;
  browseWorkspace(id: string, path: string, grantId?: string): void;
  previewWorkspaceFile(id: string, path: string, grantId?: string): void;
  chooseSidePreview(id: string, kind: 'file' | 'directory'): Promise<void>;
  sideLayout(id: string): SideLayout;
  sideLayoutError(id: string): string | undefined;
  setSideOpen(id: string, open: boolean): void;
  setSideExpanded(id: string, expanded: boolean): void;
  activateSideTab(id: string, tab: SideTab): void;
  openTranscriptResource(id: string, href: string): Promise<ConversationError | undefined>;
  openSideWebTab(id: string, address: string): boolean;
  updateWebPreview(command: WebPreviewCommand): Promise<void>;
  closeSideTab(id: string, key: string): void;
  openAttachment(id: string, fileId: string, name: string): void;
  attachment(fileId: string): WorkspaceResource<Blob> | undefined;
  /** A mounted sent-media preview owns a hold; the last release revokes its object URL. */
  holdAttachment(fileId: string): IDisposable;
  attachmentPreview(
    fileId: string,
  ): WorkspaceResource<{ readonly url: string; readonly text?: string }> | undefined;
  loadAttachment(fileId: string, reload?: boolean): void;
  createSideFromDraft(key: string): void;
  createSideConversation(
    input: CreateSideConversationInput,
  ): Promise<{ id: string } | { error: ConversationError }>;
  forkConversation(
    sourceId: string,
    turnId?: string,
  ): Promise<{ id: string } | { error: ConversationError }>;
  retry(id: string): void;
  createDraft(directory?: string, key?: string): string;
  landingDraftKey(scope: object): string | undefined;
  renewLandingDraft(scope: object & { readonly persistenceKey?: string }): void;
  releaseLandingDraft(scope: object & { readonly persistenceKey?: string }): void;
  chooseProjectFolder(): Promise<FolderProject | undefined>;
  setProjectHidden(id: string, hidden: boolean): boolean;
  setProjectPinned(id: string, pinned: boolean): boolean;
  draft(key: string): INewConversationModel | undefined;
  discardDraft(key: string): void;
  selectDraftProvider(key: string, provider: Provider): boolean;
  selectModel(idOrKey: string, provider: Provider, model: string, reasoningEffort: string): void;
  chooseDirectory(idOrKey: string): Promise<void>;
  setDraftDirectory(key: string, cwd: string): void;
  composer(idOrKey: string): IComposerModel;
  canSend(idOrKey: string): boolean;
  setText(idOrKey: string, text: string): void;
  foldPastedText(idOrKey: string, text: string): boolean;
  restorePastedText(idOrKey: string, key: string): Promise<boolean>;
  insertReference(id: string, text: string, reference: ConversationReference): void;
  setQuote(idOrKey: string, quote?: string): void;
  addFiles(idOrKey: string, files: readonly File[]): void;
  removeAttachment(idOrKey: string, key: string): void;
  setSettings(idOrKey: string, patch: Partial<Settings>): void;
  send(idOrKey: string, intent?: 'send' | 'steer'): void;
  resend(id: string, target: { pendingKey: string } | { turnId: string }): void;
  interrupt(id: string): void;
  stopBackgroundTasks(id: string): Promise<ConversationError | undefined>;
  compact(id: string): Promise<boolean>;
  answer(id: string, interactionId: string, answer: Answer): void;
  resumeQueue(id: string): void;
  pauseQueue(id: string): void;
  sendQueuedNow(id: string, submissionId: string, revision: number): void;
  removeQueued(id: string, submissionId: string): void;
  editQueued(id: string, submissionId: string, revision: number): Promise<boolean>;
  cancelQueuedEdit(id: string): void;
  moveQueued(id: string, submissionId: string, targetId: string, revision: number): void;
  setDirectory(id: string, cwd: string): void;
  rename(id: string, title: string): Promise<ConversationError | undefined>;
  archive(id: string, archived: boolean): Promise<ConversationError | undefined>;
  setSectionExpanded(kind: ConversationSection['kind'], open: boolean): void;
  pin(id: string, pinned: boolean): void;
  completionShown(id: string, shown: CompletionPosition): void;
  markCompletionRead(id: string, shown: CompletionPosition): void;
  remove(id: string): void;
  loadProviders(): void;
  loadModels(provider: Provider): void;
}

export const IAgentConversationService = createServiceId<IAgentConversationService>()(
  'agentConversationService',
);
