import type {
  Conversation,
  GetConversationData,
  NativeHistoryCandidate as WireNativeHistory,
  FolderProject as WireProject,
} from '@batonai/proto/daemon/v1/agent-conversation';
import {
  encodeAnswer,
  formatTimestamp,
  mapEvent,
  mapInteraction,
  mapMessage,
  mapTurn,
  mapTurnContent,
} from '../../common/agent-event-mapper';
import { parse, providerSchema, required, sequence } from '../../common/daemon-response';
import { mapQueue, mapSettings, mapSubmission } from '../../common/session-input-mapper';
import type {
  ConversationSnapshot,
  ConversationSummary,
  FolderProject,
  NativeImportCandidate,
} from '../agent-conversation-data.interface';
import { conversationStatus } from './agent-conversation-schema';

export { encodeItem, mapQueue, mapSubmission } from '../../common/session-input-mapper';

export { encodeAnswer, mapEvent, mapInteraction, mapMessage, mapTurn, mapTurnContent };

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
    parentSessionId,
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
    parentSessionId: parentSessionId || undefined,
    lastMessagePreview,
    createdAt: formatTimestamp(createdAt),
    updatedAt: formatTimestamp(updatedAt),
    lastTurnSentAt: lastTurnSentAt ? formatTimestamp(lastTurnSentAt) : undefined,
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
    createdAt: formatTimestamp(wire.createdAt),
    updatedAt: formatTimestamp(wire.updatedAt),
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
