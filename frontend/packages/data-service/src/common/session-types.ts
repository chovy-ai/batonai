export type PermissionMode = 'default' | 'auto' | 'full_access';

export interface Reason {
  code: number;
  msg: string;
}

export interface Settings {
  model: string;
  reasoningEffort: string;
  speed: string;
  permissionMode: PermissionMode;
}

export interface CompletionPosition {
  turnId: string;
  seq: number;
}

export interface FileRef {
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
}

/** A cloud resource a user message carries; name, type and size are snapshots taken at upload. */
export interface Attachment {
  resourceId: string;
  name: string;
  mimeType: string;
  size: number;
}

export type MessageKind = 'delegation';

export interface Message {
  messageId: string;
  turnId: string;
  role: 'user' | 'assistant';
  submissionId: string;
  text: string;
  attachments: Attachment[];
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
  decisions?: readonly ('once' | 'session' | 'declined')[];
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
  input: SubmitInput;
  createdAt: string;
}

export interface Queue {
  revision: number;
  paused: boolean;
  reason?: Reason;
  submissionIds: string[];
  prioritySubmissionId?: string;
  /** System submissions included in submissionIds but hidden from the user. */
  hiddenCount?: number;
}

export interface ConversationReference {
  kind: 'session';
  id: string;
  label: string;
  offset: number;
}

export interface SubmitInput {
  text: string;
  attachments: Attachment[];
  references?: readonly ConversationReference[];
  model?: string | null;
  reasoningEffort?: string | null;
  speed?: string | null;
  permissionMode?: PermissionMode | null;
  /** Set by the daemon on wake messages; never sent by the renderer. */
  kind?: MessageKind;
  /** Structured targets selected in the composer. */
  mentions?: readonly { kind: 'provider' | 'agent'; id: string; name: string }[];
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

export type ItemStatus = 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';

export interface FileEdit {
  path: string;
  kind: 'add' | 'delete' | 'update' | 'move';
  movePath?: string;
  evidence?: string;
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
  | { type: 'session.updated'; payload: unknown }
);

export interface TurnContent {
  turn: Turn;
  messages: Message[];
  events: readonly ConversationEvent[];
  interactions: Interaction[];
}

export interface TurnPage {
  turns: readonly TurnContent[];
  hasOlderTurns: boolean;
}

export interface EventPage {
  events: readonly ConversationEvent[];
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

export type QueueAction =
  | { type: 'resume' | 'pause' }
  | { type: 'remove'; submissionId: string }
  | { type: 'replace'; submissionId: string; input: SubmitInput }
  | { type: 'send_now'; submissionId: string; expectedTurnId?: string }
  | { type: 'reorder'; submissionIds: readonly string[] };
