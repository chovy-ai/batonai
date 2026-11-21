import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDaemonSubscription } from '@batonai/infra';

export type Provider = 'claude' | 'codex';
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
export interface ConversationSummary {
  conversationId: string;
  listSeq: number;
  provider: Provider;
  title: string;
  cwd: string;
  status: 'idle' | 'running';
  archived: boolean;
  queueCount: number;
  pendingInteractionCount: number;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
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
}
export interface SubmitItem {
  text: string;
  files: FileRef[];
  paths: PathRef[];
  model?: string | null;
  reasoningEffort?: string | null;
  serviceTier?: string | null;
  permissionMode?: PermissionMode | null;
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
  | 'error';
export type ItemStatus = 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';
export interface FileEdit {
  path: string;
  kind: 'add' | 'delete' | 'update' | 'move';
  movePath?: string;
  diff?: string;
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
      payload: { title?: string; cwd?: string; archived?: boolean; settings?: Partial<Settings> };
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

/** Queries daemon resources and validates topic payloads. Request failures propagate unchanged. */
export interface IAgentConversationDataService extends BrandedService {
  listConversations(
    afterListSeq?: number,
    signal?: AbortSignal,
  ): Promise<{ listSeq: number; conversations: ConversationSummary[] }>;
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
  }): Promise<ConversationSummary>;
  updateConversation(
    conversationId: string,
    patch: { title?: string; archived?: boolean },
  ): Promise<void>;
  updateSettings(conversationId: string, patch: Partial<Settings>): Promise<void>;
  setDirectory(conversationId: string, cwd: string): Promise<void>;
  deleteConversation(conversationId: string): Promise<void>;
  submit(
    conversationId: string,
    item: SubmitItem,
  ): Promise<{ submission: Submission; queue: Queue; turn?: Turn }>;
  steer(
    conversationId: string,
    input: { text: string; files: FileRef[]; paths: PathRef[] },
  ): Promise<{ message: Message }>;
  interruptTurn(conversationId: string, turnId: string): Promise<void>;
  answerInteraction(conversationId: string, interactionId: string, answer: Answer): Promise<void>;
  updateQueue(
    conversationId: string,
    action: { type: 'resume' } | { type: 'remove'; submissionId: string },
    revision: number,
  ): Promise<Queue>;
  subscribeConversations(receive: (push: ListPush) => void): IDaemonSubscription;
  subscribeConversation(
    conversationId: string,
    receive: (push: ConversationPush) => void,
  ): IDaemonSubscription;
}

export const IAgentConversationDataService = createServiceId<IAgentConversationDataService>()(
  'agentConversationDataService',
);
