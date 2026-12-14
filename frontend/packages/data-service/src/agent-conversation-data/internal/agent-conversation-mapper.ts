import type {
  Conversation,
  GetConversationData,
} from '@batonai/proto/daemon/v1/agent-conversation';
import {
  encodeAnswer,
  formatTimestamp,
  mapEvent,
  mapMessage,
  mapTurn,
  mapTurnContent,
} from '../../common/agent-event-mapper';
import { parse, providerSchema, required, sequence } from '../../common/daemon-response';
import { mapQueue, mapSettings, mapSubmission } from '../../common/session-input-mapper';
import type {
  ConversationSnapshot,
  ConversationSummary,
} from '../contract/agent-conversation-data.interface';
import { conversationStatus } from './agent-conversation-schema';

export { encodeInput, mapQueue, mapSubmission } from '../../common/session-input-mapper';

export { encodeAnswer, mapEvent, mapMessage, mapTurn, mapTurnContent };

export function mapSummary(wire: Conversation | undefined): ConversationSummary {
  const {
    conversationId,
    version,
    provider,
    title,
    cwd,
    status,
    archived,
    pinned,
    queueCount,
    pendingInteractionCount,
    backgroundTasks,
    parentSessionId,
    createdAt,
    lastTurnSentAt,
    completion,
    readCompletionSeq,
  } = required(wire);
  const created = formatTimestamp(createdAt);
  const lastTurn = lastTurnSentAt ? formatTimestamp(lastTurnSentAt) : undefined;
  return {
    conversationId,
    listSeq: sequence(version),
    provider: parse(providerSchema, provider),
    title,
    cwd,
    status: parse(conversationStatus, status),
    archived,
    pinned,
    queueCount,
    pendingInteractionCount,
    ...(backgroundTasks && { backgroundTasks }),
    parentSessionId: parentSessionId || undefined,
    lastMessagePreview: '',
    createdAt: created,
    updatedAt: lastTurn ?? created,
    lastTurnSentAt: lastTurn,
    completion: completion
      ? { turnId: completion.turnId, seq: sequence(completion.seq) }
      : undefined,
    readCompletionSeq: sequence(readCompletionSeq),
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
