import type {
  ICloudStreamService,
  ICloudTransportService,
  IDaemonSubscription,
} from '@batonai/infra';
import type { ICloudSandboxDataService } from '../../cloud-sandbox-data';
import type {
  Answer,
  ConversationEvent,
  ConversationListSegment,
  ConversationListSnapshot,
  ConversationPush,
  ConversationResourcePage,
  ConversationSearchPage,
  ConversationSegmentPage,
  ConversationSnapshot,
  ConversationSummary,
  EventPage,
  Interaction,
  ListPush,
  Message,
  PermissionMode,
  Provider,
  Queue,
  QueueAction,
  Settings,
  Submission,
  SubmitInput,
  Turn,
  TurnContent,
} from '../contract/agent-conversation-data.interface';
import {
  asRecord,
  DEFAULT_CLOUD_SANDBOX_CWD,
  mapCloudConversationSummary,
  mapCloudDeltaPush,
  mapCloudEvent,
  mapCloudItem,
  mapCloudTurn,
  num,
  str,
  toPermissionMode,
} from './cloud-agent-conversation-mapper';

const EMPTY_QUEUE: Queue = { revision: 0, paused: false, submissionIds: [] };

const cloudFields = {
  sandboxId: 'sandbox_id',
  reasoningEffort: 'reasoning_effort',
  permissionMode: 'permission_mode',
} as const;

export interface CloudConversationDeps {
  readonly cloud: ICloudTransportService;
  readonly stream: ICloudStreamService;
  readonly sandbox: ICloudSandboxDataService;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function buildTurnMap(rawTurns: unknown[]): {
  turnMap: Map<string, TurnContent>;
  orderedTurns: TurnContent[];
} {
  const turnMap = new Map<string, TurnContent>();
  const orderedTurns: TurnContent[] = [];
  for (const entry of rawTurns) {
    const turn = mapCloudTurn(entry);
    if (!turn) {
      continue;
    }
    const content: TurnContent = { turn, messages: [], events: [], interactions: [] };
    turnMap.set(turn.turnId, content);
    orderedTurns.push(content);
  }
  return { turnMap, orderedTurns };
}

function hasInteractionRequestDetails(interaction: Interaction): boolean {
  const req = interaction.request;
  if ('questions' in req) {
    return req.questions.length > 0;
  }
  return Boolean(req.tool || req.command || req.reason || req.paths.length > 0);
}

function mergeInteraction(existing: Interaction, incoming: Interaction): Interaction {
  const useIncomingReq = hasInteractionRequestDetails(incoming);
  return {
    ...existing,
    ...incoming,
    kind: useIncomingReq ? incoming.kind : existing.kind,
    itemId: incoming.itemId ?? existing.itemId,
    createdAt: existing.createdAt || incoming.createdAt,
    request: useIncomingReq ? incoming.request : existing.request,
    answer: incoming.answer ?? existing.answer,
  };
}

function appendTurnEvent(turnEntry: TurnContent, ev: ConversationEvent): void {
  if (ev.type === 'turn.completed') {
    turnEntry.turn = {
      ...turnEntry.turn,
      status: ev.payload.status,
      reason: ev.payload.reason ?? turnEntry.turn.reason,
      usage: ev.payload.usage ?? turnEntry.turn.usage,
      completedAt: ev.payload.completedAt ?? turnEntry.turn.completedAt,
    };
    return;
  }
  if (ev.type === 'message.created') {
    if (!turnEntry.messages.some((m) => m.messageId === ev.payload.messageId)) {
      turnEntry.messages.push(ev.payload);
    }
    return;
  }
  if (ev.type === 'interaction.requested' || ev.type === 'interaction.resolved') {
    const idx = turnEntry.interactions.findIndex(
      (item) => item.interactionId === ev.payload.interactionId,
    );
    if (idx >= 0) {
      const existing = turnEntry.interactions[idx];
      turnEntry.interactions[idx] = existing ? mergeInteraction(existing, ev.payload) : ev.payload;
    } else {
      turnEntry.interactions.push(ev.payload);
    }
    return;
  }
  if (
    ev.type === 'item.started' ||
    ev.type === 'item.completed' ||
    ev.type === 'item.updated' ||
    ev.type === 'item.delta'
  ) {
    turnEntry.events = [...turnEntry.events, ev];
  }
}

function applyEventsToTurns(
  rawEvents: unknown[],
  turnMap: Map<string, TurnContent>,
  initialLastSeq: number,
): number {
  let lastSeq = initialLastSeq;
  for (const entry of rawEvents) {
    const ev = mapCloudEvent(entry);
    if (!ev) {
      continue;
    }
    if (ev.seq > lastSeq) {
      lastSeq = ev.seq;
    }
    const turnEntry = turnMap.get(ev.turnId);
    if (turnEntry) {
      appendTurnEvent(turnEntry, ev);
    }
  }
  return lastSeq;
}

function parseItemPayload(raw: string): Record<string, unknown> {
  try {
    return asRecord(JSON.parse(raw)) ?? {};
  } catch {
    return {};
  }
}

function applyMissingItemsToTurns(rawItems: unknown[], turnMap: Map<string, TurnContent>): void {
  for (const entry of rawItems) {
    const itemObj = asRecord(entry);
    if (!itemObj) {
      continue;
    }
    const turnEntry = turnMap.get(str(itemObj.turn_id));
    if (!turnEntry) {
      continue;
    }
    const itemId = str(itemObj.item_id);
    const item = mapCloudItem(
      {
        ...parseItemPayload(str(itemObj.payload_json)),
        id: itemId,
        kind: str(itemObj.kind),
        status: str(itemObj.status),
      },
      itemId,
    );
    if (!item) {
      continue;
    }
    const alreadyPresent = turnEntry.events.some(
      (ev) =>
        ev.itemId === item.itemId && (ev.type === 'item.completed' || ev.type === 'item.updated'),
    );
    if (alreadyPresent) {
      continue;
    }
    const seq = num(itemObj.seq);
    const updatedAt = str(itemObj.updated_at) || new Date().toISOString();
    const evType = item.status === 'in_progress' ? 'item.updated' : 'item.completed';
    turnEntry.events = [
      ...turnEntry.events,
      {
        seq,
        turnId: turnEntry.turn.turnId,
        turnSeq: seq,
        itemId: item.itemId,
        final: evType === 'item.completed',
        createdAt: updatedAt,
        firstSeq: seq,
        firstAt: updatedAt,
        type: evType,
        payload: item,
      },
    ];
  }
}

function buildQueueState(convObj: Record<string, unknown>): Queue {
  const errCode = num(convObj.queue_error_code);
  const errMsg = str(convObj.queue_error_msg);
  return {
    revision: 0,
    paused: Boolean(convObj.queue_paused),
    reason: errCode !== 0 || errMsg ? { code: errCode, msg: errMsg } : undefined,
    submissionIds: [],
  };
}

export async function listCloudConversations(
  deps: CloudConversationDeps,
  signal?: AbortSignal,
): Promise<ConversationListSnapshot> {
  const raw = await deps.cloud.request(
    'GET',
    '/v1/conversations?include_archived=true&limit=200',
    undefined,
    signal,
  );
  const items = asArray(asRecord(raw)?.conversations);
  const conversations = items
    .map(mapCloudConversationSummary)
    .filter((item): item is ConversationSummary => Boolean(item));
  const listSeq = conversations.reduce((max, item) => Math.max(max, item.listSeq), 0);
  return { listSeq, conversations, projects: [] };
}

export async function listCloudConversationsSegment(
  deps: CloudConversationDeps,
  segment: ConversationListSegment,
  options?: { signal?: AbortSignal },
): Promise<ConversationSegmentPage> {
  const snap = await listCloudConversations(deps, options?.signal);
  const conversations = snap.conversations.filter((item) => {
    if (segment === 'archived') {
      return item.archived;
    }
    if (segment === 'pinned') {
      return !item.archived && item.pinned;
    }
    return !item.archived && !item.pinned;
  });
  return { conversations };
}

export async function searchCloudConversations(
  deps: CloudConversationDeps,
  query: string,
  options?: { signal?: AbortSignal },
): Promise<ConversationSearchPage> {
  const q = query.trim().toLowerCase();
  const snap = await listCloudConversations(deps, options?.signal);
  const conversations = q
    ? snap.conversations.filter(
        (item) => item.title.toLowerCase().includes(q) || item.cwd.toLowerCase().includes(q),
      )
    : snap.conversations;
  return { conversations };
}

export async function getCloudConversation(
  deps: CloudConversationDeps,
  conversationId: string,
  signal?: AbortSignal,
): Promise<ConversationSnapshot> {
  const encoded = encodeURIComponent(conversationId);
  const [convRaw, turnsRaw, itemsRaw, eventsRaw] = await Promise.all([
    deps.cloud.request('GET', `/v1/conversations/${encoded}`, undefined, signal),
    deps.cloud.request('GET', `/v1/conversations/${encoded}/turns`, undefined, signal),
    deps.cloud.request('GET', `/v1/conversations/${encoded}/items`, undefined, signal),
    deps.cloud.request(
      'GET',
      `/v1/conversations/${encoded}/events?after_seq=0&limit=500`,
      undefined,
      signal,
    ),
  ]);

  const convObj = asRecord(asRecord(convRaw)?.conversation);
  const summary = mapCloudConversationSummary(convObj);
  if (!summary || !convObj) {
    throw new Error(`Conversation ${conversationId} not found`);
  }

  const settings: Settings = {
    model: str(convObj.model),
    reasoningEffort: str(convObj.reasoning_effort),
    speed: str(convObj.speed),
    permissionMode: toPermissionMode(convObj.permission_mode),
  };

  const { turnMap, orderedTurns } = buildTurnMap(asArray(asRecord(turnsRaw)?.turns));
  const lastSeq = applyEventsToTurns(
    asArray(asRecord(eventsRaw)?.events),
    turnMap,
    num(convObj.last_seq),
  );
  applyMissingItemsToTurns(asArray(asRecord(itemsRaw)?.items), turnMap);

  return {
    conversation: summary,
    settings,
    turns: orderedTurns,
    hasOlderTurns: false,
    queue: buildQueueState(convObj),
    submissions: [],
    lastSeq,
  };
}

export async function listCloudEvents(
  deps: CloudConversationDeps,
  conversationId: string,
  afterSeq: number,
  limit: number,
  signal?: AbortSignal,
): Promise<EventPage> {
  const raw = await deps.cloud.request(
    'GET',
    `/v1/conversations/${encodeURIComponent(conversationId)}/events?after_seq=${afterSeq}&limit=${limit}`,
    undefined,
    signal,
  );
  const items = asArray(asRecord(raw)?.events);
  const events: ConversationEvent[] = [];
  let lastSeq = afterSeq;
  for (const entry of items) {
    const ev = mapCloudEvent(entry);
    if (!ev) {
      continue;
    }
    if (ev.seq > lastSeq) {
      lastSeq = ev.seq;
    }
    events.push(ev);
  }
  return { events, lastSeq };
}

export async function createCloudConversation(
  deps: CloudConversationDeps,
  input: {
    provider: Provider;
    cwd: string;
    settings: Partial<Settings>;
    input?: SubmitInput;
  },
): Promise<ConversationSummary> {
  const sb = await deps.sandbox.ensureSandbox();
  const raw = await deps.cloud.request('POST', '/v1/conversations', {
    [cloudFields.sandboxId]: sb.id,
    provider: input.provider,
    cwd: input.cwd || DEFAULT_CLOUD_SANDBOX_CWD,
    model: input.settings.model ?? '',
    [cloudFields.reasoningEffort]: input.settings.reasoningEffort ?? '',
    speed: input.settings.speed ?? '',
    [cloudFields.permissionMode]: input.settings.permissionMode ?? 'default',
  });
  let summary = mapCloudConversationSummary(asRecord(raw)?.conversation);
  if (!summary) {
    throw new Error('Cloud server returned empty conversation on create');
  }
  if (input.input?.text) {
    await submitCloudMessage(deps, summary.conversationId, input.input);
    summary = { ...summary, status: 'running', lastMessagePreview: input.input.text };
  }
  return summary;
}

export async function updateCloudConversation(
  deps: CloudConversationDeps,
  conversationId: string,
  patch: { title?: string; archived?: boolean; pinned?: boolean },
): Promise<void> {
  await deps.cloud.request(
    'PATCH',
    `/v1/conversations/${encodeURIComponent(conversationId)}`,
    patch,
  );
}

export async function updateCloudSettings(
  deps: CloudConversationDeps,
  conversationId: string,
  patch: Partial<Settings>,
): Promise<void> {
  const body: Record<string, unknown> = {};
  if (patch.model !== undefined) {
    body.model = patch.model;
  }
  if (patch.reasoningEffort !== undefined) {
    body[cloudFields.reasoningEffort] = patch.reasoningEffort;
  }
  if (patch.speed !== undefined) {
    body.speed = patch.speed;
  }
  if (patch.permissionMode !== undefined) {
    body[cloudFields.permissionMode] = patch.permissionMode;
  }
  await deps.cloud.request(
    'PATCH',
    `/v1/conversations/${encodeURIComponent(conversationId)}`,
    body,
  );
}

export async function saveCloudProviderPermission(
  deps: CloudConversationDeps,
  provider: Provider,
  mode: PermissionMode,
  conversationId?: string,
): Promise<void> {
  await deps.cloud.request('PUT', `/v1/conversation-permissions/${encodeURIComponent(provider)}`, {
    [cloudFields.permissionMode]: mode,
  });
  if (conversationId) {
    await updateCloudSettings(deps, conversationId, { permissionMode: mode });
  }
}

export async function deleteCloudConversation(
  deps: CloudConversationDeps,
  conversationId: string,
): Promise<void> {
  await deps.cloud.request('DELETE', `/v1/conversations/${encodeURIComponent(conversationId)}`);
}

export async function submitCloudMessage(
  deps: CloudConversationDeps,
  conversationId: string,
  input: SubmitInput,
): Promise<{ submission: Submission; queue: Queue; turn?: Turn }> {
  const raw = await deps.cloud.request(
    'POST',
    `/v1/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      text: input.text,
      model: input.model ?? '',
      [cloudFields.reasoningEffort]: input.reasoningEffort ?? '',
      speed: input.speed ?? '',
    },
  );
  const obj = asRecord(raw);
  const submissionId = str(obj?.submission_id);
  const turnId = str(obj?.turn_id);
  const queued = Boolean(obj?.queued);
  const now = new Date().toISOString();
  const submission: Submission = {
    submissionId,
    status: queued ? 'queued' : 'attached',
    input,
    createdAt: now,
  };
  const turn: Turn | undefined = turnId
    ? { turnId, index: 1, status: 'running', startedAt: now }
    : undefined;
  return { submission, queue: EMPTY_QUEUE, turn };
}

export async function steerCloudConversation(
  deps: CloudConversationDeps,
  conversationId: string,
  input: { text: string },
): Promise<{ message: Message }> {
  const raw = await deps.cloud.request(
    'POST',
    `/v1/conversations/${encodeURIComponent(conversationId)}/steer`,
    { text: input.text },
  );
  const messageId = str(asRecord(raw)?.message_id);
  return {
    message: {
      messageId,
      turnId: '',
      role: 'user',
      submissionId: '',
      text: input.text,
      attachments: [],
      steered: true,
      createdAt: new Date().toISOString(),
    },
  };
}

export async function interruptCloudTurn(
  deps: CloudConversationDeps,
  conversationId: string,
): Promise<void> {
  await deps.cloud.request(
    'POST',
    `/v1/conversations/${encodeURIComponent(conversationId)}/interrupt`,
    {},
  );
}

export async function compactCloudConversation(
  deps: CloudConversationDeps,
  conversationId: string,
): Promise<string> {
  const raw = await deps.cloud.request(
    'POST',
    `/v1/conversations/${encodeURIComponent(conversationId)}/messages`,
    { text: '/compact', compact: true },
  );
  return str(asRecord(raw)?.turn_id);
}

export async function answerCloudInteraction(
  deps: CloudConversationDeps,
  conversationId: string,
  interactionId: string,
  answer: Answer,
): Promise<void> {
  const answers: Record<string, { values: string[] }> = {};
  for (const [k, v] of Object.entries(answer.answers ?? {})) {
    answers[k] = { values: v };
  }
  await deps.cloud.request(
    'POST',
    `/v1/conversations/${encodeURIComponent(conversationId)}/interactions/${encodeURIComponent(interactionId)}/respond`,
    {
      status: answer.status,
      scope: answer.scope ?? '',
      answers,
      msg: answer.msg ?? '',
    },
  );
}

export async function updateCloudQueue(
  deps: CloudConversationDeps,
  conversationId: string,
  action: QueueAction,
): Promise<Queue> {
  const encoded = encodeURIComponent(conversationId);
  if (action.type === 'resume') {
    await deps.cloud.request('POST', `/v1/conversations/${encoded}/queue/resume`, {});
  } else if (action.type === 'remove') {
    await deps.cloud.request('DELETE', `/v1/conversations/${encoded}/queue`);
  }
  return EMPTY_QUEUE;
}

export async function stopCloudBackgroundTasks(
  deps: CloudConversationDeps,
  conversationId: string,
): Promise<void> {
  await deps.cloud.request(
    'POST',
    `/v1/conversations/${encodeURIComponent(conversationId)}/background-tasks/stop`,
    {},
  );
}

export function listCloudResources(): Promise<ConversationResourcePage> {
  return Promise.resolve({ entries: [] });
}

export function subscribeCloudConversations(
  deps: CloudConversationDeps,
  receive: (push: ListPush) => void,
): IDaemonSubscription {
  const pendingRefresh = new Set<string>();
  const streamSub = deps.stream.subscribe((message) => {
    const obj = asRecord(message);
    if (str(obj?.type) !== 'hint') {
      return;
    }
    const cid = str(asRecord(obj?.hint)?.conversation_id);
    if (!cid || pendingRefresh.has(cid)) {
      return;
    }
    pendingRefresh.add(cid);
    void deps.cloud
      .request('GET', `/v1/conversations/${encodeURIComponent(cid)}`)
      .then((raw) => {
        const summary = mapCloudConversationSummary(asRecord(raw)?.conversation);
        if (summary) {
          receive({
            type: 'conversation.summaries',
            listSeq: summary.listSeq,
            conversations: [summary],
          });
        }
      })
      .catch(() => undefined)
      .finally(() => pendingRefresh.delete(cid));
  });
  return {
    ready: Promise.resolve(true),
    dispose: () => {
      streamSub.dispose();
    },
  };
}

export function subscribeCloudConversation(
  deps: CloudConversationDeps,
  conversationId: string,
  receive: (push: ConversationPush) => void,
): IDaemonSubscription {
  let active = true;
  let fetching = false;
  let needsRefetch = false;
  let lastSeenSeq = 0;

  const catchUp = () => {
    if (!active) {
      return;
    }
    if (fetching) {
      needsRefetch = true;
      return;
    }
    fetching = true;
    const afterSeq = lastSeenSeq;
    void listCloudEvents(deps, conversationId, afterSeq, 200)
      .then((page) => {
        if (!active) {
          return;
        }
        if (page.lastSeq > lastSeenSeq) {
          lastSeenSeq = page.lastSeq;
        }
        if (page.events.length > 0 || page.lastSeq > afterSeq) {
          receive({
            type: 'conversation.events',
            conversationId,
            fromSeq: afterSeq + 1,
            toSeq: page.lastSeq,
            events: [...page.events],
          });
        }
      })
      .catch(() => undefined)
      .finally(() => {
        fetching = false;
        if (needsRefetch && active) {
          needsRefetch = false;
          catchUp();
        }
      });
  };

  const streamSub = deps.stream.subscribe((message) => {
    if (!active) {
      return;
    }
    const obj = asRecord(message);
    const kind = str(obj?.type);
    if (kind === 'hint') {
      const hint = asRecord(obj?.hint);
      if (str(hint?.conversation_id) !== conversationId) {
        return;
      }
      if (num(hint?.seq) > lastSeenSeq) {
        catchUp();
      }
      return;
    }
    if (kind === 'delta') {
      const delta = asRecord(obj?.delta);
      if (str(delta?.conversation_id) !== conversationId) {
        return;
      }
      const ev = mapCloudDeltaPush(delta);
      if (ev) {
        receive({
          type: 'conversation.events',
          conversationId,
          toSeq: lastSeenSeq,
          events: [ev],
        });
      }
    }
  });

  const reconnectSub = deps.stream.onReconnect(() => {
    catchUp();
  });

  return {
    ready: Promise.resolve(true),
    dispose: () => {
      active = false;
      streamSub.dispose();
      reconnectSub.dispose();
    },
  };
}
