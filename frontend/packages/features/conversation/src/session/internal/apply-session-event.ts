import type {
  ConversationEvent,
  Interaction,
  Item,
  Queue,
  Submission,
  Turn,
  TurnContent,
} from '@batonai/data-service';
import type { SessionSnapshot } from '../contract/session.interface';
import { SessionItemModel } from './session-item-model';
import type { SessionModel } from './session-model';
import { SessionTurnModel } from './session-turn-model';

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

function upsertSubmission(model: SessionModel, submission: Submission): void {
  const index = model.submissions.findIndex(
    (item) => item.submissionId === submission.submissionId,
  );
  if (index >= 0) {
    const next = [...model.submissions];
    next[index] = submission;
    model.submissions = next;
  } else {
    model.submissions = [...model.submissions, submission];
  }
}

export function setModelQueueState(
  model: SessionModel,
  queue: Queue,
  submission?: Submission,
): void {
  model.queue = { ...queue, submissionIds: [...queue.submissionIds] };
  if (submission) {
    upsertSubmission(model, submission);
  }
}

function upsertItem(
  model: SessionModel,
  turnModel: SessionTurnModel,
  item: Item,
  firstAt: string,
  updatedAt: string,
  seq: number,
): void {
  const existing = model.itemsById.get(item.itemId);
  if (!existing) {
    const created = new SessionItemModel(item, firstAt || updatedAt, updatedAt || firstAt, seq);
    model.itemsById.set(item.itemId, created);
    if (!turnModel.itemIds.includes(item.itemId)) {
      turnModel.itemIds.push(item.itemId);
    }
    return;
  }
  existing.kind = item.kind;
  existing.status = item.status;
  if (item.text !== undefined) {
    existing.text = item.text;
  }
  if (item.output !== undefined) {
    existing.output = item.output;
  }
  existing.data = { ...existing.data, ...item };
  if (!existing.firstAt && (firstAt || updatedAt)) {
    existing.firstAt = firstAt || updatedAt;
  }
  if (updatedAt) {
    existing.updatedAt = updatedAt;
  }
  if (seq > 0) {
    existing.lastSeq = seq;
  }
}

function patchItem(
  model: SessionModel,
  itemId: string,
  patch: Partial<Item>,
  updatedAt: string,
  seq: number,
): void {
  const existing = model.itemsById.get(itemId);
  if (!existing) {
    return;
  }
  if (patch.status !== undefined) {
    existing.status = patch.status;
  }
  if (patch.text !== undefined) {
    existing.text = patch.text;
  }
  if (patch.output !== undefined) {
    existing.output = patch.output;
  }
  const hasMetadata = Object.keys(patch).some(
    (key) => key !== 'text' && key !== 'output' && key !== 'status',
  );
  if (hasMetadata) {
    existing.data = { ...existing.data, ...patch };
  }
  if (updatedAt) {
    existing.updatedAt = updatedAt;
  }
  if (seq > 0) {
    existing.lastSeq = seq;
  }
}

function appendItemDelta(
  model: SessionModel,
  itemId: string,
  field: 'text' | 'output',
  delta: string,
  updatedAt: string,
  seq: number,
): void {
  const existing = model.itemsById.get(itemId);
  if (!existing) {
    return;
  }
  if (field === 'text') {
    existing.text = `${existing.text ?? ''}${delta}`;
  } else {
    existing.output = `${existing.output ?? ''}${delta}`;
  }
  if (updatedAt) {
    existing.updatedAt = updatedAt;
  }
  if (seq > 0) {
    existing.lastSeq = seq;
  }
}

function upsertInteraction(
  model: SessionModel,
  turnModel: SessionTurnModel,
  incoming: Interaction,
): void {
  const existing = model.interactionsById.get(incoming.interactionId);
  const next = existing ? mergeInteraction(existing, incoming) : incoming;
  model.interactionsById.set(incoming.interactionId, next);
  if (!turnModel.interactionIds.includes(incoming.interactionId)) {
    turnModel.interactionIds.push(incoming.interactionId);
  }
}

function writeTurnContent(model: SessionModel, content: TurnContent): SessionTurnModel {
  let turnModel = model.turnsById.get(content.turn.turnId);
  if (!turnModel) {
    turnModel = new SessionTurnModel(content.turn, model);
    model.turnsById.set(turnModel.turnId, turnModel);
  } else {
    turnModel.turn = content.turn;
  }

  for (const message of content.messages) {
    model.messagesById.set(message.messageId, message);
    if (!turnModel.messageIds.includes(message.messageId)) {
      turnModel.messageIds.push(message.messageId);
    }
  }

  for (const event of content.events) {
    applyItemEvent(model, turnModel, event);
  }

  for (const interaction of content.interactions) {
    upsertInteraction(model, turnModel, interaction);
  }
  return turnModel;
}

function applyItemEvent(
  model: SessionModel,
  turnModel: SessionTurnModel,
  event: ConversationEvent,
): void {
  if (event.type === 'item.started' || event.type === 'item.completed') {
    upsertItem(model, turnModel, event.payload, event.firstAt, event.createdAt, event.seq);
    return;
  }
  if (event.type === 'item.updated') {
    patchItem(model, event.itemId, event.payload, event.createdAt, event.seq);
    return;
  }
  if (event.type === 'item.delta') {
    appendItemDelta(
      model,
      event.itemId,
      event.payload.field,
      event.payload.text,
      event.createdAt,
      event.seq,
    );
  }
}

export function applySnapshotToModel(model: SessionModel, snapshot: SessionSnapshot): void {
  model.turnsById.clear();
  model.messagesById.clear();
  model.itemsById.clear();
  model.interactionsById.clear();
  const nextTurnIds: string[] = [];
  for (const content of snapshot.turns) {
    const turnModel = writeTurnContent(model, content);
    nextTurnIds.push(turnModel.turnId);
  }
  model.turnIds = nextTurnIds;
  model.hasOlderTurns = snapshot.hasOlderTurns;
  model.queue = { ...snapshot.queue, submissionIds: [...snapshot.queue.submissionIds] };
  model.submissions = [...snapshot.submissions];
  if (snapshot.cwd !== undefined) {
    model.cwd = snapshot.cwd;
  }
}

export function prependTurnsToModel(
  model: SessionModel,
  older: readonly TurnContent[],
  hasOlderTurns: boolean,
): void {
  const existingIds = new Set(model.turnIds);
  const prepended: string[] = [];
  for (const content of older) {
    if (existingIds.has(content.turn.turnId)) {
      continue;
    }
    const turnModel = writeTurnContent(model, content);
    prepended.push(turnModel.turnId);
  }
  if (prepended.length > 0) {
    model.turnIds.unshift(...prepended);
  }
  model.hasOlderTurns = hasOlderTurns;
}

function findTurnModelForEvent(
  model: SessionModel,
  event: ConversationEvent,
  eventTurnId: string,
): SessionTurnModel | undefined {
  if (eventTurnId) {
    const direct = model.turnsById.get(eventTurnId);
    if (direct) {
      return direct;
    }
  }
  if (!event.itemId) {
    return undefined;
  }
  for (const turnId of model.turnIds) {
    const turnModel = model.turnsById.get(turnId);
    if (turnModel?.itemIds.includes(event.itemId)) {
      return turnModel;
    }
  }
  const activeId = model.activeTurnId ?? model.turnIds[model.turnIds.length - 1];
  return activeId ? model.turnsById.get(activeId) : undefined;
}

function ensureTurnModel(model: SessionModel, turn: Turn): SessionTurnModel {
  const existing = model.turnsById.get(turn.turnId);
  if (existing) {
    existing.turn = turn;
    return existing;
  }
  const created = new SessionTurnModel(turn, model);
  model.turnsById.set(created.turnId, created);
  model.turnIds.push(created.turnId);
  return created;
}

function applyMessageCreated(
  model: SessionModel,
  event: Extract<ConversationEvent, { type: 'message.created' }>,
): void {
  const turnId = event.turnId || event.payload.turnId;
  if (!turnId) {
    return;
  }
  let turnModel = model.turnsById.get(turnId);
  if (!turnModel) {
    const lastId = model.turnIds[model.turnIds.length - 1];
    const nextIndex = ((lastId ? model.turnsById.get(lastId)?.turn.index : 0) ?? 0) + 1;
    turnModel = ensureTurnModel(model, {
      turnId,
      index: nextIndex,
      status: 'running',
      startedAt: event.payload.createdAt,
    });
  }
  model.messagesById.set(event.payload.messageId, event.payload);
  if (!turnModel.messageIds.includes(event.payload.messageId)) {
    turnModel.messageIds.push(event.payload.messageId);
  }
}

export function applySessionEvent(model: SessionModel, event: ConversationEvent): void {
  if (event.type === 'queue.updated') {
    model.queue = { ...event.payload, submissionIds: [...event.payload.submissionIds] };
    return;
  }
  if (event.type === 'submission.updated') {
    upsertSubmission(model, event.payload);
    return;
  }
  if (event.type === 'conversation.updated') {
    if (event.payload.cwd !== undefined) {
      model.cwd = event.payload.cwd;
    }
    return;
  }
  if (event.type === 'turn.started' || event.type === 'turn.completed') {
    ensureTurnModel(model, event.payload);
    return;
  }
  if (event.type === 'message.created') {
    applyMessageCreated(model, event);
    return;
  }

  const turnModel = findTurnModelForEvent(model, event, event.turnId);
  if (!turnModel) {
    return;
  }
  if (event.type === 'interaction.requested' || event.type === 'interaction.resolved') {
    upsertInteraction(model, turnModel, event.payload);
    return;
  }
  applyItemEvent(model, turnModel, event);
}
