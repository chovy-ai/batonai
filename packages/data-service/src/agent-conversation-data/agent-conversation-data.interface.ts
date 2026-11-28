import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDaemonSubscription } from '@batonai/infra';

export type Provider = 'claude' | 'codex' | 'antigravity';
export type PermissionMode = 'default' | 'auto' | 'full_access';
export interface Reason {
  code: number;
  msg: string;
}
export interface Settings {
  model: string;
  reasoningEffort: string;
  serviceTier: string;
  permissionMode: PermissionMode;
}
export interface CompletionPosition {
  turnId: string;
  seq: number;
}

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

export interface ConversationListSnapshot {
  listSeq: number;
  conversations: ConversationSummary[];
  projects: FolderProject[];
  providerPermissions?: Readonly<Partial<Record<Provider, PermissionMode>>>;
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
  /** Delegated children whose task is still running; absent when none. */
  runningDelegations?: number;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
  lastTurnSentAt?: string;
  completion?: CompletionPosition;
  readCompletionSeq: number;
  side?: SideLineage;
  fork?: ForkLineage;
  projectId?: string;
  /** The conversation that delegated this one; absent for normal conversations. */
  parentConversationId?: string;
}
export interface FileRef {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
}
export interface PathRef {
  path: string;
  kind: 'file' | 'directory';
}
/** Marks a message the daemon submitted to wake a parent after its delegation ended. */
export type MessageKind = 'delegation';
export interface Message {
  messageId: string;
  turnId: string;
  role: 'user' | 'assistant';
  submissionId: string;
  text: string;
  files: FileRef[];
  paths: PathRef[];
  steered: boolean;
  createdAt: string;
  /** Absent for user input. */
  kind?: MessageKind;
}
export interface Usage {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  costUsd: number;
}
export interface Turn {
  turnId: string;
  index: number;
  status: 'running' | 'completed' | 'interrupted' | 'failed';
  reason?: Reason;
  usage?: Usage;
  startedAt: string;
  completedAt?: string;
}
export interface ApprovalRequest {
  tool: string;
  command: string;
  cwd: string;
  paths: string[];
  reason: string;
  input: unknown;
}
export interface QuestionRequest {
  questions: {
    id: string;
    header: string;
    text: string;
    options: { label: string; description: string }[];
    multiSelect: boolean;
    allowOther: boolean;
    secret: boolean;
  }[];
}
export interface Interaction {
  interactionId: string;
  turnId: string;
  itemId?: string;
  kind: 'approval' | 'question';
  status: 'pending' | Answer['status'];
  detached: boolean;
  request: ApprovalRequest | QuestionRequest;
  answer?: Answer;
  createdAt: string;
  resolvedAt?: string;
}
export interface Answer {
  status: 'approved' | 'declined' | 'answered' | 'cancelled';
  scope?: 'once' | 'session';
  answers?: Record<string, string[]>;
  msg?: string;
}
export interface Submission {
  submissionId: string;
  clientRequestId?: string;
  status: 'queued' | 'attached' | 'removed';
  messageId?: string;
  item: SubmitItem;
  createdAt: string;
}
export interface Queue {
  revision: number;
  paused: boolean;
  reason?: Reason;
  submissionIds: string[];
  prioritySubmissionId?: string;
}
export interface ConversationReference {
  kind: 'session';
  id: string;
  label: string;
  offset: number;
}

export interface SubmitItem {
  text: string;
  files: FileRef[];
  paths: PathRef[];
  references?: readonly ConversationReference[];
  model?: string | null;
  reasoningEffort?: string | null;
  serviceTier?: string | null;
  permissionMode?: PermissionMode | null;
  /** Set by the daemon on wake messages; never sent by the renderer. */
  kind?: MessageKind;
  /** The finished delegation a wake message reports. */
  childConversationId?: string;
}
export type ItemKind =
  | 'assistant_text'
  | 'reasoning'
  | 'command'
  | 'file_change'
  | 'tool_call'
  | 'image'
  | 'compaction'
  | 'background_task'
  | 'delegation'
  | 'error';
/** The daemon's MCP server name for delegation tool calls. */
export const delegationToolServer = 'batonai_delegation';
export type ItemStatus = 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';
export interface FileEdit {
  path: string;
  kind: 'add' | 'delete' | 'update' | 'move';
  movePath?: string;
  evidence?: string;
  diff?: string;
}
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
export type ConversationResource = { seq: number; turnId: string } & (
  | { kind: 'file'; file: FileRef }
  | { kind: 'change'; change: FileChangeRevision }
);
export interface ConversationResourcePage {
  entries: ConversationResource[];
  nextBefore?: number;
  incomplete?: boolean;
}
export interface Item {
  itemId: string;
  kind: ItemKind;
  status: ItemStatus;
  parentItemId?: string;
  text?: string;
  command?: string;
  cwd?: string;
  output?: string;
  exitCode?: number;
  durationMs?: number;
  elapsedMs?: number;
  input?: unknown;
  result?: unknown;
  changes?: FileEdit[];
  changesIncomplete?: boolean;
  tool?: string;
  server?: string;
  mimeType?: string;
  fileId?: string;
  error?: Reason;
  /** delegation: the child session. */
  sessionId?: string;
  /** delegation: the child session's owner; `id` is the child conversation. */
  owner?: ItemOwner;
  /** delegation: the child session's provider. */
  provider?: string;
}
export interface ItemOwner {
  kind: string;
  id: string;
}
export type ConversationEvent = {
  seq: number;
  turnId: string;
  turnSeq: number;
  itemId: string;
  final: boolean;
  createdAt: string;
  firstSeq: number;
  firstAt: string;
} & (
  | { type: 'message.created'; payload: Message }
  | { type: 'turn.started' | 'turn.completed'; payload: Turn }
  | { type: 'item.started' | 'item.completed'; payload: Item }
  | { type: 'item.updated'; payload: Partial<Item> }
  | { type: 'item.delta'; payload: { field: 'text' | 'output'; text: string } }
  | { type: 'interaction.requested' | 'interaction.resolved'; payload: Interaction }
  | { type: 'queue.updated'; payload: Queue }
  | { type: 'submission.updated'; payload: Submission }
  | {
      type: 'conversation.updated';
      payload: {
        title?: string;
        cwd?: string;
        archived?: boolean;
        pinned?: boolean;
        settings?: Partial<Settings>;
      };
    }
  | { type: 'conversation.resources_changed'; payload: unknown }
);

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
export interface TurnContent {
  turn: Turn;
  messages: Message[];
  events: ConversationEvent[];
  interactions: Interaction[];
}
export interface TurnPage {
  turns: TurnContent[];
  hasOlderTurns: boolean;
}
export interface EventPage {
  events: ConversationEvent[];
  lastSeq: number;
}

export interface TurnNavigationQuery {
  beforeIndex?: number;
  afterIndex?: number;
  aroundIndex?: number;
  limit?: number;
  includeTurns?: boolean;
}

export interface TurnNavigationEntry {
  turnId: string;
  index: number;
  preview: string;
}

export interface TurnNavigationPage {
  count: number;
  entries: readonly TurnNavigationEntry[];
  turns: readonly TurnContent[];
  hasEarlier: boolean;
  hasLater: boolean;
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
export type QueueAction =
  | { type: 'resume' | 'pause' }
  | { type: 'remove'; submissionId: string }
  | { type: 'replace'; submissionId: string; item: SubmitItem }
  | { type: 'send_now'; submissionId: string; expectedTurnId?: string }
  | { type: 'reorder'; submissionIds: readonly string[] };

/** Queries daemon resources and validates topic payloads. Request failures propagate unchanged. */
export interface IAgentConversationDataService extends BrandedService {
  listConversations(afterListSeq?: number, signal?: AbortSignal): Promise<ConversationListSnapshot>;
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
    item: SubmitItem,
    clientRequestId?: string,
  ): Promise<{ submission: Submission; queue: Queue; turn?: Turn }>;
  steer(
    conversationId: string,
    input: { text: string; files: FileRef[]; paths: PathRef[] },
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
