import type {
  ConversationEvent,
  Interaction,
  Item,
  Message,
  Turn,
  TurnContent,
} from '@batonai/data-service';
import type { TurnEntry } from '@batonai/feature-agent-conversation';
import type { IssueTaskRunModel } from './issue-task-run-model';
import { TaskInteractionModel } from './task-interaction-model';
import { TaskItemModel } from './task-item-model';
import { TaskMessageModel } from './task-message-model';
import { TaskTurnModel } from './task-turn-model';

export function applyTaskEvent(model: IssueTaskRunModel, event: ConversationEvent): void {
  if (event.seq > model.seq) {
    model.seq = event.seq;
  }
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
    case 'queue.updated':
    case 'conversation.updated':
    case 'conversation.resources_changed':
      break;
  }
}

export function applyTaskTurnContent(model: IssueTaskRunModel, content: TurnContent): void {
  writeTurn(model, content.turn);
  for (const interaction of content.interactions) {
    writeInteraction(model, interaction, undefined, false);
  }
  for (const event of content.events) {
    applyTaskEvent(model, event);
  }
  for (const message of content.messages) {
    writeMessage(model, message);
  }
  for (const interaction of content.interactions) {
    writeInteraction(model, interaction, undefined, true);
  }
}

function writeTurn(model: IssueTaskRunModel, resource: Turn): TaskTurnModel {
  let turn = model.turns.get(resource.turnId);
  if (!turn) {
    turn = new TaskTurnModel(resource, model.items);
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

function turnForMessage(model: IssueTaskRunModel, message: Message): TaskTurnModel {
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

function writeMessage(
  model: IssueTaskRunModel,
  message: Message,
  seq = Number.MAX_SAFE_INTEGER,
): void {
  if (model.messages.has(message.messageId)) {
    return;
  }
  const turn = turnForMessage(model, message);
  model.messages.set(message.messageId, new TaskMessageModel(message));
  turn.messageIds.push(message.messageId);
  if (message.role === 'user') {
    insertEntry(turn, { type: 'user_message', id: message.messageId, seq });
  }
}

function writeInteraction(
  model: IssueTaskRunModel,
  interaction: Interaction,
  seq: number | undefined,
  replace: boolean,
): void {
  const existing = model.interactions.get(interaction.interactionId);
  const turn = model.turns.get(interaction.turnId);
  if (!existing && turn) {
    model.interactions.set(interaction.interactionId, new TaskInteractionModel(interaction));
    turn.interactionIds.push(interaction.interactionId);
  } else if (
    existing &&
    replace &&
    (existing.interaction.status === 'pending' || interaction.status !== 'pending')
  ) {
    existing.interaction =
      interaction.detached || !existing.interaction.detached
        ? interaction
        : { ...interaction, detached: true };
    if (interaction.status !== 'pending') {
      existing.answering = false;
      existing.error = undefined;
    }
  }
  if (
    turn &&
    ((interaction.kind === 'question' && seq !== undefined) || interaction.detached) &&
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
  model: IssueTaskRunModel,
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
  model.items.set(id, new TaskItemModel(item, firstSeq, event.seq));
  if (!current) {
    const index = turn.itemIds.findIndex(
      (other) => (model.items.get(other)?.firstSeq ?? 0) > firstSeq,
    );
    turn.itemIds.splice(index < 0 ? turn.itemIds.length : index, 0, id);
    insertEntry(turn, { type: 'item', id, seq: firstSeq });
  }
}

function mergeItem(item: TaskItemModel, patch: Partial<Item>): void {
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

function insertEntry(turn: TaskTurnModel, entry: TurnEntry): void {
  const index = turn.entries.findIndex((previous) => previous.seq > entry.seq);
  turn.entries.splice(index < 0 ? turn.entries.length : index, 0, entry);
}
