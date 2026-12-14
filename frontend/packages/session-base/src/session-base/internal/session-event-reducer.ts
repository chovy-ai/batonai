import type { ConversationEvent, Queue, Submission, TurnContent } from '@batonai/data-service';
import type { SessionDraftState, SessionSnapshot } from '../contract/session-base.interface';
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
      turnEntry.interactions[idx] = next;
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

  let turnEntry = model.turns.find((item) => item.turn.turnId === event.turnId);
  if (!turnEntry && event.type === 'turn.started') {
    turnEntry = { turn: { ...event.payload }, messages: [], events: [], interactions: [] };
    model.turns.push(turnEntry);
    return;
  }
  if (turnEntry) {
    applyTurnEvent(turnEntry, event);
  }
}

export function snapshotModelDraft(model: SessionModel): SessionDraftState {
  return {
    text: model.draftText,
    files: [...model.attachments],
    paths: [...model.paths],
    pastedFileIds: [...model.pastedFileIds],
    quote: model.quote,
    references: [...model.references],
  };
}

export function restoreModelDraft(model: SessionModel, draft: SessionDraftState): void {
  model.draftText = draft.text;
  model.attachments = [...draft.files];
  model.paths = [...draft.paths];
  model.pastedFileIds = [...draft.pastedFileIds];
  model.quote = draft.quote;
  model.references = [...(draft.references ?? [])];
}

export function clearModelDraft(model: SessionModel): void {
  model.draftText = '';
  model.attachments = [];
  model.paths = [];
  model.pastedFileIds = [];
  model.quote = undefined;
  model.references = [];
}
