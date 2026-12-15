import type {
  ApprovalRequest,
  ConversationEvent,
  ConversationSummary,
  FileEdit,
  Interaction,
  Item,
  ItemKind,
  ItemStatus,
  Message,
  PermissionMode,
  Provider,
  QuestionRequest,
  Turn,
} from '../contract/agent-conversation-data.interface';

export const DEFAULT_CLOUD_SANDBOX_CWD = '/home/node/batonai/workspaces';

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return undefined;
}

export function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function num(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return 0;
}

export function toProvider(value: unknown): Provider {
  if (value === 'codex' || value === 'antigravity') {
    return value;
  }
  return 'claude';
}

export function toPermissionMode(value: unknown): PermissionMode {
  if (value === 'auto' || value === 'full_access') {
    return value;
  }
  return 'default';
}

export function mapCloudConversationSummary(raw: unknown): ConversationSummary | undefined {
  const obj = asRecord(raw);
  const id = str(obj?.id);
  if (!obj || !id) {
    return undefined;
  }
  const createdAt = str(obj.created_at) || new Date().toISOString();
  const lastTurnSentAt =
    typeof obj.last_turn_sent_at === 'string' ? obj.last_turn_sent_at : undefined;
  const lastSeq = num(obj.last_seq);
  return {
    conversationId: id,
    listSeq: lastSeq,
    provider: toProvider(obj.provider),
    title: str(obj.title),
    cwd: str(obj.cwd) || DEFAULT_CLOUD_SANDBOX_CWD,
    status: str(obj.running_turn_id) ? 'running' : 'idle',
    archived: Boolean(obj.archived),
    pinned: Boolean(obj.pinned),
    queueCount: num(obj.queued_count),
    pendingInteractionCount: 0,
    lastMessagePreview: '',
    createdAt,
    updatedAt: lastTurnSentAt ?? createdAt,
    lastTurnSentAt,
    readCompletionSeq: 0,
  };
}

export function mapCloudTurn(
  raw: unknown,
  defaults?: { turnId?: string; status?: Turn['status']; startedAt?: string; completedAt?: string },
): Turn | undefined {
  const obj = asRecord(raw);
  const turnId = str(obj?.id) || str(obj?.turn_id) || (defaults?.turnId ?? '');
  if (!obj || !turnId) {
    return undefined;
  }
  const statusRaw = str(obj.status) || str(obj.turn_status);
  const status: Turn['status'] =
    statusRaw === 'completed' || statusRaw === 'interrupted' || statusRaw === 'failed'
      ? statusRaw
      : (defaults?.status ?? 'running');
  const failureObj = asRecord(obj.failure);
  const errorCode = num(failureObj?.code ?? obj.error_code);
  const errorMsg = str(failureObj?.msg) || str(obj.error_msg);
  const usageObj = asRecord(obj.usage) ?? obj;
  const inputTokens = num(usageObj.input_tokens);
  const cachedInputTokens = num(usageObj.cached_input_tokens);
  const outputTokens = num(usageObj.output_tokens);
  const reasoningTokens = num(usageObj.reasoning_tokens);
  const costUsd = num(usageObj.cost_usd);
  const hasUsage =
    inputTokens > 0 ||
    cachedInputTokens > 0 ||
    outputTokens > 0 ||
    reasoningTokens > 0 ||
    costUsd > 0;
  return {
    turnId,
    index: num(obj.seq) || 1,
    status,
    reason: errorCode !== 0 || errorMsg ? { code: errorCode, msg: errorMsg } : undefined,
    usage: hasUsage
      ? { inputTokens, cachedInputTokens, outputTokens, reasoningTokens, costUsd }
      : undefined,
    startedAt: str(obj.started_at) || defaults?.startedAt || new Date().toISOString(),
    completedAt: typeof obj.ended_at === 'string' ? obj.ended_at : defaults?.completedAt,
  };
}

const VALID_ITEM_KINDS = new Set<ItemKind>([
  'assistant_text',
  'reasoning',
  'command',
  'file_change',
  'tool_call',
  'image',
  'compaction',
  'background_task',
  'delegation',
  'error',
]);

const VALID_ITEM_STATUSES = new Set<ItemStatus>([
  'in_progress',
  'completed',
  'failed',
  'declined',
  'cancelled',
]);

function mapFileEdits(raw: unknown): FileEdit[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const out: FileEdit[] = [];
  for (const entry of raw) {
    const obj = asRecord(entry);
    const path = str(obj?.path);
    if (!obj || !path) {
      continue;
    }
    const kindRaw = str(obj.kind);
    const kind: FileEdit['kind'] =
      kindRaw === 'add' || kindRaw === 'delete' || kindRaw === 'move' ? kindRaw : 'update';
    out.push({
      path,
      kind,
      movePath: str(obj.move_path) || undefined,
      evidence: str(obj.evidence) || undefined,
      diff: str(obj.diff) || undefined,
    });
  }
  return out;
}

export function mapCloudItem(raw: unknown, fallbackId = ''): Item | undefined {
  const obj = asRecord(raw);
  if (!obj) {
    return undefined;
  }
  const itemId = str(obj.item_id) || str(obj.id) || fallbackId;
  if (!itemId) {
    return undefined;
  }
  const kindRaw = str(obj.kind) as ItemKind;
  const kind: ItemKind = VALID_ITEM_KINDS.has(kindRaw) ? kindRaw : 'assistant_text';
  const statusRaw = str(obj.status) as ItemStatus;
  const status: ItemStatus = VALID_ITEM_STATUSES.has(statusRaw) ? statusRaw : 'in_progress';
  const errObj = asRecord(obj.error);
  return {
    itemId,
    kind,
    status,
    parentItemId: str(obj.parent_item_id) || undefined,
    text: typeof obj.text === 'string' ? obj.text : undefined,
    command: typeof obj.command === 'string' ? obj.command : undefined,
    cwd: typeof obj.cwd === 'string' ? obj.cwd : undefined,
    output: typeof obj.output === 'string' ? obj.output : undefined,
    exitCode: obj.exit_code !== undefined ? num(obj.exit_code) : undefined,
    durationMs: obj.duration_ms !== undefined ? num(obj.duration_ms) : undefined,
    elapsedMs: obj.elapsed_ms !== undefined ? num(obj.elapsed_ms) : undefined,
    input: obj.input,
    result: obj.result,
    changes: mapFileEdits(obj.changes),
    changesIncomplete:
      typeof obj.changes_incomplete === 'boolean' ? obj.changes_incomplete : undefined,
    tool: typeof obj.tool === 'string' ? obj.tool : undefined,
    server: typeof obj.server === 'string' ? obj.server : undefined,
    mimeType: typeof obj.mime_type === 'string' ? obj.mime_type : undefined,
    fileId: typeof obj.file_id === 'string' ? obj.file_id : undefined,
    error: errObj ? { code: num(errObj.code), msg: str(errObj.msg) } : undefined,
  };
}

function mapInteractionRequest(
  kind: 'approval' | 'question',
  obj: Record<string, unknown>,
): ApprovalRequest | QuestionRequest {
  if (kind === 'question') {
    const qObj = asRecord(obj.question) ?? asRecord(obj.request) ?? obj;
    const rawQuestions = Array.isArray(qObj.questions) ? qObj.questions : [];
    return {
      questions: rawQuestions
        .map((entry) => {
          const q = asRecord(entry);
          if (!q) {
            return undefined;
          }
          const rawOpts = Array.isArray(q.options) ? q.options : [];
          return {
            id: str(q.id),
            header: str(q.header),
            text: str(q.text),
            options: rawOpts
              .map((opt) => {
                const o = asRecord(opt);
                return o ? { label: str(o.label), description: str(o.description) } : undefined;
              })
              .filter((item): item is { label: string; description: string } => Boolean(item)),
            multiSelect: Boolean(q.multi_select ?? q.multiSelect),
            allowOther: Boolean(q.allow_other ?? q.allowOther),
            secret: Boolean(q.secret),
          };
        })
        .filter((item): item is QuestionRequest['questions'][number] => Boolean(item)),
    };
  }
  const aObj = asRecord(obj.approval) ?? asRecord(obj.request) ?? obj;
  const rawPaths = Array.isArray(aObj.paths) ? aObj.paths.map(str).filter(Boolean) : [];
  return {
    tool: str(aObj.tool),
    command: str(aObj.command),
    cwd: str(aObj.cwd),
    paths: rawPaths,
    reason: str(aObj.reason),
    input: aObj.input,
  };
}

function mapInteraction(
  raw: unknown,
  turnId: string,
  itemId: string,
  createdAt: string,
  resolved: boolean,
): Interaction | undefined {
  const obj = asRecord(raw);
  if (!obj) {
    return undefined;
  }
  const interactionId = str(obj.interaction_id) || str(obj.id);
  if (!interactionId) {
    return undefined;
  }
  const kind: 'approval' | 'question' = str(obj.kind) === 'question' ? 'question' : 'approval';
  const statusRaw = str(obj.status);
  const status: Interaction['status'] =
    statusRaw === 'approved' ||
    statusRaw === 'declined' ||
    statusRaw === 'answered' ||
    statusRaw === 'cancelled'
      ? statusRaw
      : resolved
        ? 'answered'
        : 'pending';
  return {
    interactionId,
    turnId: str(obj.turn_id) || turnId,
    itemId: str(obj.item_id) || itemId || undefined,
    kind,
    status,
    detached: Boolean(obj.detached),
    request: mapInteractionRequest(kind, obj),
    createdAt: str(obj.created_at) || createdAt,
    resolvedAt: resolved ? createdAt : undefined,
  };
}

function parseJson(raw: string): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  try {
    return asRecord(JSON.parse(raw)) ?? {};
  } catch {
    return {};
  }
}

interface EventBase {
  seq: number;
  turnId: string;
  turnSeq: number;
  itemId: string;
  final: boolean;
  createdAt: string;
  firstSeq: number;
  firstAt: string;
}

function mapMessageEvent(base: EventBase, payload: Record<string, unknown>): ConversationEvent {
  const msg: Message = {
    messageId: str(payload.message_id) || `msg-${base.seq}`,
    turnId: str(payload.turn_id) || base.turnId,
    role: 'user',
    submissionId: str(payload.submission_id),
    text: str(payload.text),
    attachments: [],
    steered: Boolean(payload.steered),
    createdAt: base.createdAt,
  };
  return { ...base, type: 'message.created', payload: msg };
}

function mapTurnEvent(
  type: 'turn.started' | 'turn.completed',
  base: EventBase,
  payload: Record<string, unknown>,
): ConversationEvent | undefined {
  const turnPayload = asRecord(payload.turn) ?? payload;
  const turn = mapCloudTurn(turnPayload, {
    turnId: base.turnId,
    status: type === 'turn.started' ? 'running' : 'completed',
    startedAt: base.createdAt,
    completedAt: type === 'turn.completed' ? base.createdAt : undefined,
  });
  return turn ? { ...base, turnId: turn.turnId, type, payload: turn } : undefined;
}

function mapItemEvent(
  type: 'item.started' | 'item.completed',
  base: EventBase,
  payload: Record<string, unknown>,
): ConversationEvent | undefined {
  const item = mapCloudItem(payload.item ?? payload, base.itemId);
  if (!item) {
    return undefined;
  }
  if (type === 'item.completed' && item.status === 'in_progress') {
    item.status = 'completed';
  }
  return { ...base, itemId: item.itemId, type, payload: item };
}

function mapInteractionEvent(
  type: 'interaction.requested' | 'interaction.resolved',
  base: EventBase,
  payload: Record<string, unknown>,
): ConversationEvent | undefined {
  const interaction = mapInteraction(
    payload.interaction ?? payload,
    base.turnId,
    base.itemId,
    base.createdAt,
    type === 'interaction.resolved',
  );
  return interaction ? { ...base, type, payload: interaction } : undefined;
}

function mapConversationUpdatedEvent(
  base: EventBase,
  payload: Record<string, unknown>,
): ConversationEvent {
  return {
    ...base,
    type: 'conversation.updated',
    payload: {
      title: typeof payload.title === 'string' ? payload.title : undefined,
      cwd: typeof payload.cwd === 'string' ? payload.cwd : undefined,
      archived: typeof payload.archived === 'boolean' ? payload.archived : undefined,
      pinned: typeof payload.pinned === 'boolean' ? payload.pinned : undefined,
    },
  };
}

export function mapCloudEvent(raw: unknown): ConversationEvent | undefined {
  const obj = asRecord(raw);
  if (!obj) {
    return undefined;
  }
  const type = str(obj.type);
  const seq = num(obj.seq);
  const createdAt = str(obj.created_at) || new Date().toISOString();
  const payload = parseJson(str(obj.payload_json));
  const base: EventBase = {
    seq,
    turnId: str(obj.turn_id),
    turnSeq: seq,
    itemId: str(obj.item_id),
    final: type === 'turn.completed' || type === 'item.completed',
    createdAt,
    firstSeq: seq,
    firstAt: createdAt,
  };

  switch (type) {
    case 'message.created':
      return mapMessageEvent(base, payload);
    case 'turn.started':
    case 'turn.completed':
      return mapTurnEvent(type, base, payload);
    case 'item.started':
    case 'item.completed':
      return mapItemEvent(type, base, payload);
    case 'interaction.requested':
    case 'interaction.resolved':
      return mapInteractionEvent(type, base, payload);
    case 'conversation.updated':
      return mapConversationUpdatedEvent(base, payload);
    default:
      return undefined;
  }
}

export function mapCloudDeltaPush(rawDelta: unknown): ConversationEvent | undefined {
  const delta = asRecord(rawDelta);
  if (!delta) {
    return undefined;
  }
  const itemId = str(delta.item_id);
  const op = str(delta.op);
  if (!itemId) {
    return undefined;
  }
  const now = new Date().toISOString();
  const base = {
    seq: 0,
    turnId: '',
    turnSeq: 0,
    itemId,
    final: false,
    createdAt: now,
    firstSeq: 0,
    firstAt: now,
  };
  if (op === 'append') {
    const field = str(delta.field) === 'output' ? 'output' : 'text';
    const content = str(delta.content);
    if (!content) {
      return undefined;
    }
    return { ...base, type: 'item.delta', payload: { field, text: content } };
  }
  if (op === 'replace') {
    const item = mapCloudItem(parseJson(str(delta.item_json)), itemId);
    if (!item) {
      return undefined;
    }
    return { ...base, type: 'item.updated', payload: item };
  }
  return undefined;
}
