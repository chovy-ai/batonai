import type {
  Answer,
  Attachment,
  CompletionPosition,
  ConversationEvent,
  EventPage,
  FileEdit,
  FileRef,
  ItemStatus,
  Message,
  PermissionMode,
  Queue,
  QueueAction,
  Settings,
  Submission,
  SubmitInput,
  Turn,
  TurnContent,
  TurnNavigationPage,
  TurnNavigationQuery,
  TurnPage,
} from '../../common/session-types';

export type {
  Answer,
  ApprovalRequest,
  Attachment,
  CompletionPosition,
  ConversationEvent,
  ConversationReference,
  EventPage,
  FileEdit,
  FileRef,
  Interaction,
  Item,
  ItemKind,
  ItemOwner,
  ItemStatus,
  Message,
  MessageKind,
  PermissionMode,
  QuestionRequest,
  Queue,
  QueueAction,
  Reason,
  Settings,
  Submission,
  SubmitInput,
  Turn,
  TurnContent,
  TurnNavigationEntry,
  TurnNavigationPage,
  TurnNavigationQuery,
  TurnPage,
  Usage,
} from '../../common/session-types';

import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDaemonSubscription } from '@batonai/infra';

export type Provider = 'claude' | 'codex' | 'antigravity';
export interface SideLineage {
  sourceConversationId: string;
  sourceTurnId?: string;
  quote?: string;
}

export interface CreateSideConversationInput extends SideLineage {
  clientRequestId: string;
  queueTransfer?: { submissionId: string; queueRevision: number };
}

export interface ForkLineage {
  sourceConversationId: string;
  sourceTurnId: string;
}

export interface ForkConversationInput {
  sourceConversationId: string;
  sourceTurnId?: string;
  clientRequestId: string;
}

export interface FolderProject {
  id: string;
  path: string;
  title: string;
  isDefault: boolean;
  iconDataUrl?: string;
}

export interface NativeImportCandidate {
  sourceId: string;
  provider: Provider;
  title: string;
  cwd: string;
  createdAt: string;
  updatedAt: string;
  importedId?: string;
}

export interface NativeImportPage {
  candidates: NativeImportCandidate[];
  nextCursor?: string;
}

export interface NativeImportOutcome {
  sourceId: string;
  conversationId?: string;
  status: 'imported' | 'skipped' | 'failed';
  message: string;
}

export type ConversationListSegment = 'pinned' | 'recent' | 'archived';

export interface ConversationSegmentPage {
  conversations: ConversationSummary[];
  nextCursor?: string;
  providerPermissions?: Readonly<Partial<Record<Provider, PermissionMode>>>;
}

export interface ConversationSearchPage {
  conversations: ConversationSummary[];
  nextCursor?: string;
}

export interface ConversationListSnapshot {
  listSeq: number;
  conversations: ConversationSummary[];
  projects: FolderProject[];
  providerPermissions?: Readonly<Partial<Record<Provider, PermissionMode>>>;
  nextCursors?: Readonly<Partial<Record<ConversationListSegment, string>>>;
}

export interface ConversationSummary {
  conversationId: string;
  listSeq: number;
  provider: Provider;
  title: string;
  cwd: string;
  status: 'idle' | 'running';
  archived: boolean;
  pinned: boolean;
  queueCount: number;
  pendingInteractionCount: number;
  backgroundTasks?: number;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
  lastTurnSentAt?: string;
  completion?: CompletionPosition;
  readCompletionSeq: number;
  side?: SideLineage;
  fork?: ForkLineage;
  projectId?: string;
  /** Parent runtime session, regardless of its owning business module. */
  parentSessionId?: string;
}
/** Marks a message the daemon submitted to wake a parent after its delegation ended. */
/** The daemon's MCP server name for delegation tool calls. */
export const delegationToolServer = 'batonai_delegation';
export interface FileChangeRevision extends Omit<FileEdit, 'diff'> {
  index: number;
  hasDiff: boolean;
  status: ItemStatus;
}

export interface ConversationUsage {
  context?: {
    usedTokens: number;
    limitTokens?: number;
    model?: string;
  };
  plan?: string;
  windows: readonly {
    id: string;
    label: string;
    usedPercent: number;
    resetsAt?: string;
  }[];
  accountUpdatedAt?: string;
  accountUnavailable?: boolean;
  stale: boolean;
}
export type ConversationResource = {
  seq: number;
  turnId: string;
} /** An image a provider generated, kept in the daemon's file store. */ & (
  | { kind: 'file'; file: FileRef }
  /** A cloud resource a user message carried. */
  | { kind: 'attachment'; attachment: Attachment }
  | { kind: 'change'; change: FileChangeRevision }
);
export interface ConversationResourcePage {
  entries: ConversationResource[];
  nextBefore?: number;
  incomplete?: boolean;
}
export class AgentConversationDataError extends Error {
  constructor(
    readonly kind: 'invalid-response',
    options?: ErrorOptions,
  ) {
    super('Invalid daemon agent conversation response', options);
    this.name = 'AgentConversationDataError';
  }
}

type InvalidPush = { type: 'invalid'; error: AgentConversationDataError };
export type ListPush =
  | { type: 'conversation.summaries'; listSeq: number; conversations: ConversationSummary[] }
  | { type: 'conversation.deleted'; listSeq: number; conversationId: string }
  | InvalidPush;
export type ConversationPush =
  | {
      type: 'conversation.events';
      conversationId: string;
      fromSeq?: number;
      toSeq: number;
      events?: ConversationEvent[];
    }
  | InvalidPush;

export interface ConversationSnapshot {
  conversation: ConversationSummary;
  settings: Settings;
  turns: TurnContent[];
  hasOlderTurns: boolean;
  queue: Queue;
  submissions: Submission[];
  lastSeq: number;
}
export interface WorkspaceEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
}

export interface WorkspaceDirectory {
  path: string;
  entries: readonly WorkspaceEntry[];
  truncated: boolean;
}

export interface WorkspacePreviewGrant {
  grantId: string;
  root: string;
  path: string;
  kind: 'file' | 'directory';
}

export type WorkspaceLookupResult =
  | { location: WorkspacePreviewGrant }
  | { problem: 'missing' | 'denied' | 'ambiguous' | 'incomplete' };

export type WorkspacePreview =
  | { kind: 'text' | 'html'; path: string; text: string; truncated?: boolean }
  | { kind: 'image'; path: string; image: Blob }
  | { kind: 'pdf'; path: string; document: Blob };

/** Updates exactly the waiting queue revision observed by the caller. */
/** Queries daemon resources and validates topic payloads. Request failures propagate unchanged. */
export interface IAgentConversationDataService extends BrandedService {
  listConversations(afterListSeq?: number, signal?: AbortSignal): Promise<ConversationListSnapshot>;
  listConversationsSegment(
    segment: ConversationListSegment,
    options?: { cursor?: string; limit?: number; signal?: AbortSignal },
  ): Promise<ConversationSegmentPage>;
  searchConversations(
    query: string,
    options?: { cursor?: string; limit?: number; signal?: AbortSignal },
  ): Promise<ConversationSearchPage>;
  stopBackgroundTasks(id: string): Promise<void>;
  readUsage(provider: Provider, id: string, force: boolean): Promise<ConversationUsage>;
  addFolderProject(path: string): Promise<FolderProject>;
  getConversation(
    conversationId: string,
    turnLimit: number,
    signal?: AbortSignal,
  ): Promise<ConversationSnapshot>;
  listTurns(
    conversationId: string,
    beforeIndex: number,
    limit: number,
    signal?: AbortSignal,
  ): Promise<TurnPage>;
  getTurnNavigation(
    conversationId: string,
    query: TurnNavigationQuery,
    signal?: AbortSignal,
  ): Promise<TurnNavigationPage>;
  listWorkspaceDirectory(
    conversationId: string,
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspaceDirectory>;
  readWorkspaceFile(
    conversationId: string,
    path: string,
    signal?: AbortSignal,
    grantId?: string,
  ): Promise<WorkspacePreview>;
  locateWorkspaceResource(
    conversationId: string,
    path: string,
    kind: WorkspacePreviewGrant['kind'],
    hints?: readonly string[],
    incomplete?: boolean,
  ): Promise<WorkspaceLookupResult>;
  grantWorkspacePreview(
    id: string,
    path: string,
    kind: WorkspacePreviewGrant['kind'],
  ): Promise<WorkspacePreviewGrant>;
  listEvents(
    conversationId: string,
    afterSeq: number,
    limit: number,
    signal?: AbortSignal,
  ): Promise<EventPage>;
  getQueue(
    conversationId: string,
    signal?: AbortSignal,
  ): Promise<{ queue: Queue; submissions: Submission[] }>;
  createConversation(input: {
    provider: Provider;
    cwd: string;
    settings: Partial<Settings>;
    input?: SubmitInput;
    clientRequestId?: string;
  }): Promise<ConversationSummary>;
  createSideConversation(input: CreateSideConversationInput): Promise<ConversationSummary>;
  forkConversation(input: ForkConversationInput): Promise<ConversationSummary>;
  compactConversation(conversationId: string, clientRequestId: string): Promise<string>;
  listNativeHistory(
    provider: Provider,
    cursor?: string,
    signal?: AbortSignal,
  ): Promise<NativeImportPage>;
  importNativeHistory(
    provider: Provider,
    sourceIds: readonly string[],
    projectId: string,
    signal?: AbortSignal,
  ): Promise<NativeImportOutcome[]>;
  listResources(
    conversationId: string,
    before?: number,
    signal?: AbortSignal,
  ): Promise<ConversationResourcePage>;
  readChange(
    conversationId: string,
    seq: number,
    index: number,
    signal?: AbortSignal,
  ): Promise<FileEdit>;
  updateConversation(
    conversationId: string,
    patch: { title?: string; archived?: boolean; pinned?: boolean },
  ): Promise<void>;
  markCompletionRead(conversationId: string, shown: CompletionPosition): Promise<void>;
  updateSettings(conversationId: string, patch: Partial<Settings>): Promise<void>;
  saveProviderPermission(
    provider: Provider,
    mode: PermissionMode,
    conversationId?: string,
  ): Promise<void>;
  setDirectory(conversationId: string, cwd: string): Promise<void>;
  deleteConversation(conversationId: string): Promise<void>;
  submit(
    conversationId: string,
    input: SubmitInput,
    clientRequestId?: string,
  ): Promise<{ submission: Submission; queue: Queue; turn?: Turn }>;
  steer(
    conversationId: string,
    input: { text: string; attachments: Attachment[] },
  ): Promise<{ message: Message }>;
  interruptTurn(conversationId: string, turnId: string): Promise<void>;
  answerInteraction(conversationId: string, interactionId: string, answer: Answer): Promise<void>;
  updateQueue(conversationId: string, action: QueueAction, revision: number): Promise<Queue>;
  subscribeConversations(receive: (push: ListPush) => void): IDaemonSubscription;
  subscribeConversation(
    conversationId: string,
    receive: (push: ConversationPush) => void,
  ): IDaemonSubscription;
}

export const IAgentConversationDataService = createServiceId<IAgentConversationDataService>()(
  'agentConversationDataService',
);
