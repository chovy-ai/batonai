import type {
  ConversationEvent as WireEvent,
  Interaction as WireInteraction,
  Message as WireMessage,
  Turn as WireTurn,
  TurnContent as WireTurnContent,
} from '@batonai/proto/daemon/v1/agent-conversation';
import { type Timestamp, timestampDate } from '@bufbuild/protobuf/wkt';
import type {
  Answer,
  ConversationEvent,
  Interaction,
  Message,
  Turn,
  TurnContent,
} from '../agent-conversation-data/agent-conversation-data.interface';
import {
  answerSchema,
  approvalSchema,
  interactionKind,
  interactionStatus,
  messageKind,
  messageRole,
  parseEventPayload,
  pathKind,
  questionSchema,
  turnStatus,
} from './agent-event-schema';
import { decodeJson, parse, required, sequence } from './daemon-response';
import { mapFile } from './file-ref';

export function formatTimestamp(value: Timestamp | undefined): string {
  const timestamp = required(value);
  const prefix = timestampDate(timestamp).toISOString().slice(0, -5);
  const nanos = String(timestamp.nanos).padStart(9, '0');
  const fraction = nanos.replace(/0+$/u, '');
  return fraction ? `${prefix}.${fraction}Z` : `${prefix}Z`;
}

export function mapMessage(wire: WireMessage | undefined): Message {
  const { messageId, turnId, role, submissionId, text, files, paths, steered, createdAt, kind } =
    required(wire);
  return {
    messageId,
    turnId,
    role: parse(messageRole, role),
    submissionId,
    text,
    files: files.map(mapFile),
    steered,
    paths: paths.map(({ path, kind }) => ({ path, kind: parse(pathKind, kind) })),
    createdAt: formatTimestamp(createdAt),
    ...(kind && { kind: parse(messageKind, kind) }),
  };
}

export function mapTurn(wire: WireTurn): Turn {
  const { turnId, index, status, reason, usage, startedAt, completedAt } = wire;
  return {
    turnId,
    index: sequence(index),
    status: parse(turnStatus, status),
    reason: reason && { code: reason.code, msg: reason.msg },
    usage: usage && {
      inputTokens: sequence(usage.inputTokens),
      cachedInputTokens: sequence(usage.cachedInputTokens),
      outputTokens: sequence(usage.outputTokens),
      reasoningTokens: sequence(usage.reasoningTokens),
      costUsd: usage.costUsd,
    },
    startedAt: formatTimestamp(startedAt),
    completedAt: completedAt && formatTimestamp(completedAt),
  };
}

export function mapEvent(wire: Omit<WireEvent, '$typeName'>): ConversationEvent {
  const { seq, turnId, turnSeq, itemId, final, createdAt, firstSeq, firstAt, type, payload } = wire;
  return {
    seq: sequence(seq),
    turnId,
    turnSeq: sequence(turnSeq),
    itemId,
    final,
    createdAt: formatTimestamp(createdAt),
    firstSeq: sequence(firstSeq),
    firstAt: firstAt ? formatTimestamp(firstAt) : '',
    ...parseEventPayload(type, decodeJson(payload)),
  };
}

export function mapInteraction(wire: WireInteraction): Interaction {
  const {
    interactionId,
    turnId,
    itemId,
    kind: wireKind,
    status: wireStatus,
    detached,
    request,
    answer,
    createdAt,
    resolvedAt,
  } = wire;
  const kind = parse(interactionKind, wireKind);
  const status = parse(interactionStatus, wireStatus);
  const parsedAnswer =
    answer && answer !== 'null' ? parse(answerSchema, decodeJson(answer)) : undefined;
  return {
    interactionId,
    turnId,
    itemId: itemId || undefined,
    kind,
    status,
    detached,
    request:
      kind === 'approval'
        ? parse(approvalSchema, decodeJson(request))
        : parse(questionSchema, decodeJson(request)),
    answer: parsedAnswer && status !== 'pending' ? { ...parsedAnswer, status } : undefined,
    createdAt: formatTimestamp(createdAt),
    resolvedAt: resolvedAt && formatTimestamp(resolvedAt),
  };
}

export function mapTurnContent(wire: WireTurnContent): TurnContent {
  return {
    turn: mapTurn(required(wire.turn)),
    events: wire.events.map(mapEvent),
    messages: wire.messages.map(mapMessage),
    interactions: wire.interactions.map(mapInteraction),
  };
}

export function encodeAnswer(answer: Answer): string {
  return JSON.stringify({
    scope: answer.scope ?? '',
    answers: answer.answers ?? {},
    msg: answer.msg ?? '',
  });
}
