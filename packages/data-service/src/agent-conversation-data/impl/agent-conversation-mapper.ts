import type {
  Conversation,
  GetConversationData,
  ConversationEvent as WireEvent,
  Interaction as WireInteraction,
  Message as WireMessage,
  NativeHistoryCandidate as WireNativeHistory,
  FolderProject as WireProject,
  Queue as WireQueue,
  Settings as WireSettings,
  Submission as WireSubmission,
  Turn as WireTurn,
  TurnContent as WireTurnContent,
} from '@batonai/proto/daemon/v1/agent-conversation';
import { type Timestamp, timestampDate } from '@bufbuild/protobuf/wkt';
import { conversationFields } from '../../common/conversation-fields';
import {
  decodeJson,
  parse,
  providerSchema,
  required,
  sequence,
} from '../../common/daemon-response';
import { mapFile } from '../../common/file-ref';
import type {
  Answer,
  ConversationEvent,
  ConversationSnapshot,
  ConversationSummary,
  FolderProject,
  Interaction,
  Message,
  NativeImportCandidate,
  Queue,
  Settings,
  Submission,
  SubmitItem,
  Turn,
  TurnContent,
} from '../agent-conversation-data.interface';
import {
  answerSchema,
  approvalSchema,
  conversationStatus,
  interactionKind,
  interactionStatus,
  messageKind,
  messageRole,
  parseEventPayload,
  pathKind,
  permissionSchema,
  questionSchema,
  submissionStatus,
  submitItemSchema,
  turnStatus,
} from './agent-conversation-schema';

function time(value: Timestamp | undefined): string {
  const timestamp = required(value);
  const prefix = timestampDate(timestamp).toISOString().slice(0, -5);
  const nanos = String(timestamp.nanos).padStart(9, '0');
  const fraction = nanos.replace(/0+$/u, '');
  return fraction ? `${prefix}.${fraction}Z` : `${prefix}Z`;
}

export function mapSummary(wire: Conversation | undefined): ConversationSummary {
  const {
    conversationId,
    listSeq,
    provider,
    title,
    cwd,
    status,
    archived,
    pinned,
    projectId,
    queueCount,
    pendingInteractionCount,
    backgroundTasks,
    runningDelegations,
    parentConversationId,
    lastMessagePreview,
    createdAt,
    updatedAt,
    lastTurnSentAt,
    completion,
    readCompletionSeq,
    side,
    fork,
  } = required(wire);
  return {
    conversationId,
    listSeq: sequence(listSeq),
    provider: parse(providerSchema, provider),
    title,
    cwd,
    status: parse(conversationStatus, status),
    archived,
    pinned,
    projectId: projectId || undefined,
    queueCount,
    pendingInteractionCount,
    ...(backgroundTasks && { backgroundTasks }),
    ...(runningDelegations && { runningDelegations }),
    parentConversationId: parentConversationId || undefined,
    lastMessagePreview,
    createdAt: time(createdAt),
    updatedAt: time(updatedAt),
    lastTurnSentAt: lastTurnSentAt ? time(lastTurnSentAt) : undefined,
    completion: completion
      ? { turnId: completion.turnId, seq: sequence(completion.seq) }
      : undefined,
    readCompletionSeq: sequence(readCompletionSeq),
    side: side
      ? {
          sourceConversationId: side.sourceConversationId,
          sourceTurnId: side.sourceTurnId || undefined,
          quote: side.quote || undefined,
        }
      : undefined,
    fork: fork && {
      sourceConversationId: fork.sourceConversationId,
      sourceTurnId: fork.sourceTurnId,
    },
  };
}

export function mapNativeHistory(wire: WireNativeHistory): NativeImportCandidate {
  return {
    sourceId: wire.sourceId,
    provider: parse(providerSchema, wire.provider),
    title: wire.title,
    cwd: wire.cwd,
    createdAt: time(wire.createdAt),
    updatedAt: time(wire.updatedAt),
    importedId: wire.importedId || undefined,
  };
}

export function mapProject(wire: WireProject | undefined): FolderProject {
  const { projectId, path, title, defaultProject, iconDataUrl } = required(wire);
  return {
    id: projectId,
    path,
    title,
    isDefault: defaultProject,
    ...(iconDataUrl ? { iconDataUrl } : {}),
  };
}

function mapSettings(wire: WireSettings | undefined): Settings {
  const { model, reasoningEffort, serviceTier, permissionMode } = required(wire);
  return {
    model,
    reasoningEffort,
    serviceTier,
    permissionMode: parse(permissionSchema, permissionMode),
  };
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
    createdAt: time(createdAt),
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
    startedAt: time(startedAt),
    completedAt: completedAt && time(completedAt),
  };
}

export function mapEvent(wire: WireEvent): ConversationEvent {
  const { seq, turnId, turnSeq, itemId, final, createdAt, firstSeq, firstAt, type, payload } = wire;
  return {
    seq: sequence(seq),
    turnId,
    turnSeq: sequence(turnSeq),
    itemId,
    final,
    createdAt: time(createdAt),
    firstSeq: sequence(firstSeq),
    firstAt: firstAt ? time(firstAt) : '',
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
    createdAt: time(createdAt),
    resolvedAt: resolvedAt && time(resolvedAt),
  };
}

export function mapSubmission(wire: WireSubmission | undefined): Submission {
  const { submissionId, status, messageId, item, createdAt, clientRequestId } = required(wire);
  return {
    submissionId,
    clientRequestId: clientRequestId || undefined,
    status: parse(submissionStatus, status),
    messageId: messageId || undefined,
    item: parse(submitItemSchema, decodeJson(item)),
    createdAt: time(createdAt),
  };
}

export function mapQueue(wire: WireQueue | undefined): Queue {
  const { revision, paused, reason, submissionIds, prioritySubmissionId } = required(wire);
  return {
    revision: sequence(revision),
    paused,
    reason: reason && { code: reason.code, msg: reason.msg },
    submissionIds,
    prioritySubmissionId: prioritySubmissionId || undefined,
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

export function mapSnapshot(wire: GetConversationData | undefined): ConversationSnapshot {
  const { conversation, settings, turns, hasOlderTurns, queue, submissions, lastSeq } =
    required(wire);
  return {
    conversation: mapSummary(conversation),
    settings: mapSettings(settings),
    turns: turns.map(mapTurnContent),
    hasOlderTurns,
    queue: mapQueue(queue),
    submissions: submissions.map(mapSubmission),
    lastSeq: sequence(lastSeq),
  };
}

export function encodeItem(item: SubmitItem): string {
  return JSON.stringify({
    text: item.text,
    files: item.files.map(({ fileId, name, mimeType, size }) => ({
      [conversationFields.fileId]: fileId,
      name,
      [conversationFields.mimeType]: mimeType,
      size,
    })),
    paths: item.paths,
    references: item.references?.length ? item.references : undefined,
    model: item.model,
    [conversationFields.reasoningEffort]: item.reasoningEffort,
    [conversationFields.serviceTier]: item.serviceTier,
    [conversationFields.permissionMode]: item.permissionMode,
  });
}

export function encodeAnswer(answer: Answer): string {
  return JSON.stringify({
    scope: answer.scope ?? '',
    answers: answer.answers ?? {},
    msg: answer.msg ?? '',
  });
}
