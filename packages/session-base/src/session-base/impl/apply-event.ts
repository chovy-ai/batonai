import type {
  ConversationEvent,
  Interaction,
  Item,
  Message,
  Queue,
  Submission,
  Turn,
  TurnContent,
} from '@batonai/data-service';
import { InteractionModel } from './interaction-model';
import { ItemModel } from './item-model';
import { MessageModel } from './message-model';
import type { TurnEntry } from './project-turn-rows';
import type { SessionModel } from './session-model';
import { TurnModel } from './turn-model';

export function applyEvent(model: SessionModel, event: ConversationEvent): void {
  switch (event.type) {
    case 'turn.started':
    case 'turn.completed': {
      const turn = writeTurn(model, event.payload);
      if (event.type === 'turn.completed') {
        turn.stopping = false;
        turn.stopError = undefined;
      }
      break;
    }
    case 'message.created':
      writeMessage(model, event.payload, event.seq);
      break;
    case 'item.started':
    case 'item.completed':
      writeItem(model, event, event.payload, event.type === 'item.completed');
      break;
    case 'item.delta': {
      const item = model.items.get(event.itemId);
      if (item && event.seq > item.lastSeq) {
        item[event.payload.field] += event.payload.text;
        item.lastSeq = event.seq;
      }
      break;
    }
    case 'item.updated': {
      const item = model.items.get(event.itemId);
      if (item && event.seq > item.lastSeq) {
        mergeItem(item, event.payload);
        item.lastSeq = event.seq;
      }
      break;
    }
    case 'interaction.requested':
    case 'interaction.resolved':
      writeInteraction(model, event.payload, event.seq, event.type === 'interaction.resolved');
      break;
    case 'submission.updated':
      writeSubmission(model, event.payload);
      break;
    case 'queue.updated':
      writeQueue(model, event.payload);
      break;
    case 'conversation.updated':
      break;
    case 'conversation.resources_changed':
      break;
  }
}

export function applyTurnContent(model: SessionModel, content: TurnContent): void {
  writeTurn(model, content.turn);
  for (const interaction of content.interactions) {
    writeInteraction(model, interaction, undefined, false);
  }
  for (const event of content.events) {
    applyEvent(model, event);
  }
  for (const message of content.messages) {
    writeMessage(model, message);
  }
  for (const interaction of content.interactions) {
    writeInteraction(model, interaction, undefined, true);
  }
}

export function writeQueue(model: SessionModel, queue: Queue): void {
  if (queue.revision > model.queue.revision) {
    model.queue = queue;
  }
}

export function writeSubmission(model: SessionModel, submission: Submission): void {
  model.submissions.set(submission.submissionId, submission);
  const pending = submission.clientRequestId && model.pending.get(submission.clientRequestId);
  if (pending) {
    pending.submissionId = submission.submissionId;
    pending.messageId = submission.messageId;
    if (submission.status === 'removed') {
      model.pending.delete(pending.key);
    }
  }
}

export function reconcilePending(model: SessionModel): void {
  const submissionIds = new Set<string>();
  if (model.pending.size === 0) {
    return;
  }
  for (const { message } of model.messages.values()) {
    if (message.submissionId) {
      submissionIds.add(message.submissionId);
    }
  }
  for (const [key, pending] of model.pending) {
    if (
      (pending.messageId && model.messages.has(pending.messageId)) ||
      (pending.submissionId &&
        (submissionIds.has(pending.submissionId) ||
          model.queue.submissionIds.includes(pending.submissionId)))
    ) {
      model.pending.delete(key);
    }
  }
}

function writeTurn(model: SessionModel, resource: Turn): TurnModel {
  let turn = model.turns.get(resource.turnId);
  if (!turn) {
    turn = new TurnModel(resource, model.items, model.feedback);
    model.turns.set(resource.turnId, turn);
    model.turnIds.push(resource.turnId);
  } else if (turn.turn.status === 'running' || resource.status !== 'running') {
    turn.turn = resource;
  }
  model.turnIds.sort(
    (a, b) => (model.turns.get(a)?.turn.index ?? 0) - (model.turns.get(b)?.turn.index ?? 0),
  );
  return turn;
}

function turnForMessage(model: SessionModel, message: Message): TurnModel {
  return (
    model.turns.get(message.turnId) ??
    writeTurn(model, {
      turnId: message.turnId,
      index: Number.MAX_SAFE_INTEGER,
      status: 'running',
      startedAt: message.createdAt,
    })
  );
}

function writeMessage(model: SessionModel, message: Message, seq = Number.MAX_SAFE_INTEGER): void {
  if (model.messages.has(message.messageId)) {
    return;
  }
  const turn = turnForMessage(model, message);
  model.messages.set(message.messageId, new MessageModel(message));
  turn.messageIds.push(message.messageId);
  if (message.role === 'user') {
    insertEntry(turn, { type: 'user_message', id: message.messageId, seq });
  }
}

function writeInteraction(
  model: SessionModel,
  interaction: Interaction,
  seq: number | undefined,
  replace: boolean,
): void {
  const existing = model.interactions.get(interaction.interactionId);
  const turn = model.turns.get(interaction.turnId);
  if (!existing && turn) {
    model.interactions.set(interaction.interactionId, new InteractionModel(interaction));
    turn.interactionIds.push(interaction.interactionId);
  } else if (
    existing &&
    replace &&
    (existing.interaction.status === 'pending' || interaction.status !== 'pending')
  ) {
    const newlyDetached = interaction.detached && !existing.interaction.detached;
    existing.interaction =
      interaction.detached || !existing.interaction.detached
        ? interaction
        : { ...interaction, detached: true };
    if (interaction.status !== 'pending' || newlyDetached) {
      existing.answering = false;
      existing.error = undefined;
      existing.questionIndex = 0;
      existing.questionDraft.clear();
      if (model.selectedQuestionId === interaction.interactionId) {
        model.selectedQuestionId = undefined;
      }
    }
  }
  if (
    turn &&
    (seq !== undefined || replace) &&
    !turn.entries.some(
      (entry) => entry.type === 'interaction' && entry.id === interaction.interactionId,
    )
  ) {
    insertEntry(turn, {
      type: 'interaction',
      id: interaction.interactionId,
      seq: seq ?? Number.MAX_SAFE_INTEGER,
    });
  }
}

function writeItem(
  model: SessionModel,
  event: ConversationEvent,
  item: Item,
  complete: boolean,
): void {
  const id = event.itemId || item.itemId;
  const current = model.items.get(id);
  if (current && event.seq <= current.lastSeq) {
    return;
  }
  const turn = model.turns.get(event.turnId);
  if (!turn) {
    return;
  }
  if (current && !complete) {
    mergeItem(current, item);
    current.lastSeq = event.seq;
    return;
  }
  const firstSeq = current?.firstSeq ?? (event.firstSeq || event.seq);
  model.items.set(id, new ItemModel(item, firstSeq, event.seq, model.feedback));
  if (!current) {
    const index = turn.itemIds.findIndex(
      (other) => (model.items.get(other)?.firstSeq ?? 0) > firstSeq,
    );
    turn.itemIds.splice(index < 0 ? turn.itemIds.length : index, 0, id);
    insertEntry(turn, { type: 'item', id, seq: firstSeq });
  }
}

function mergeItem(item: ItemModel, patch: Partial<Item>): void {
  const { itemId: _id, kind, status, parentItemId, text, output, ...data } = patch;
  item.kind = kind ?? item.kind;
  item.status = status ?? item.status;
  item.parentItemId = parentItemId ?? item.parentItemId;
  item.text = text ?? item.text;
  item.output = output ?? item.output;
  if (Object.keys(data).length) {
    item.data = { ...item.data, ...data };
  }
}

function insertEntry(turn: TurnModel, entry: TurnEntry): void {
  const index = turn.entries.findIndex((previous) => previous.seq > entry.seq);
  turn.entries.splice(index < 0 ? turn.entries.length : index, 0, entry);
}
