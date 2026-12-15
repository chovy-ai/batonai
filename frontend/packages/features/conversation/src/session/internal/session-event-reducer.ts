import type { ConversationEvent, Queue, Submission, TurnContent } from '@batonai/data-service';
import type { SessionSnapshot } from '../contract/session.interface';
import type { SessionModel } from './session-model';

function cloneTurn(turn: TurnContent): TurnContent {
  return {
    turn: { ...turn.turn },
    messages: [...turn.messages],
    events: [...turn.events],
    interactions: [...turn.interactions],
  };
}

export function applySnapshotToModel(model: SessionModel, snapshot: SessionSnapshot): void {
  model.turns = snapshot.turns.map(cloneTurn);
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
  const existingIds = new Set(model.turns.map((item) => item.turn.turnId));
  const fresh = older.filter((item) => !existingIds.has(item.turn.turnId)).map(cloneTurn);
  model.turns = [...fresh, ...model.turns];
  model.hasOlderTurns = hasOlderTurns;
}

function upsertSubmission(model: SessionModel, submission: Submission): void {
  const index = model.submissions.findIndex(
    (item) => item.submissionId === submission.submissionId,
  );
  if (index >= 0) {
    model.submissions[index] = submission;
  } else {
    model.submissions.push(submission);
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

function hasInteractionRequestDetails(interaction: TurnContent['interactions'][number]): boolean {
  const req = interaction.request;
  if ('questions' in req) {
    return req.questions.length > 0;
  }
  return Boolean(req.tool || req.command || req.reason || req.paths.length > 0);
}

function mergeInteraction(
  existing: TurnContent['interactions'][number],
  incoming: TurnContent['interactions'][number],
): TurnContent['interactions'][number] {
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

function applyTurnEvent(turnEntry: TurnContent, event: ConversationEvent): void {
  if (event.type === 'turn.started' || event.type === 'turn.completed') {
    turnEntry.turn = { ...event.payload };
    return;
  }
  if (event.type === 'message.created') {
    if (!turnEntry.messages.some((msg) => msg.messageId === event.payload.messageId)) {
      turnEntry.messages.push(event.payload);
    }
    return;
  }
  if (event.type === 'interaction.requested' || event.type === 'interaction.resolved') {
    const next = event.payload;
    const idx = turnEntry.interactions.findIndex(
      (item) => item.interactionId === next.interactionId,
    );
    if (idx >= 0) {
      const existing = turnEntry.interactions[idx];
      turnEntry.interactions[idx] = existing ? mergeInteraction(existing, next) : next;
    } else {
      turnEntry.interactions.push(next);
    }
    return;
  }
  if (
    event.type === 'item.started' ||
    event.type === 'item.updated' ||
    event.type === 'item.completed' ||
    event.type === 'item.delta'
  ) {
    turnEntry.events = [...turnEntry.events, event];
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

  let turnEntry = event.turnId
    ? model.turns.find((item) => item.turn.turnId === event.turnId)
    : undefined;
  if (!turnEntry && event.itemId) {
    turnEntry =
      model.turns.find((item) => item.events.some((ev) => ev.itemId === event.itemId)) ??
      [...model.turns].reverse().find((item) => item.turn.status === 'running') ??
      model.turns[model.turns.length - 1];
  }
  if (!turnEntry && event.type === 'turn.started') {
    turnEntry = { turn: { ...event.payload }, messages: [], events: [], interactions: [] };
    model.turns.push(turnEntry);
    return;
  }
  if (turnEntry) {
    applyTurnEvent(turnEntry, event);
  }
}
