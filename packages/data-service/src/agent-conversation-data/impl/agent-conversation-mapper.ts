import type {
  Conversation,
  GetConversationData,
  NativeHistoryCandidate as WireNativeHistory,
  FolderProject as WireProject,
  Queue as WireQueue,
  Settings as WireSettings,
  Submission as WireSubmission,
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
import { conversationFields } from '../../common/conversation-fields';
import {
  decodeJson,
  parse,
  providerSchema,
  required,
  sequence,
} from '../../common/daemon-response';
import type {
  ConversationSnapshot,
  ConversationSummary,
  FolderProject,
  NativeImportCandidate,
  Queue,
  Settings,
  Submission,
  SubmitItem,
} from '../agent-conversation-data.interface';
import {
  conversationStatus,
  permissionSchema,
  submissionStatus,
  submitItemSchema,
} from './agent-conversation-schema';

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

function mapSettings(wire: WireSettings | undefined): Settings {
  const { model, reasoningEffort, serviceTier, permissionMode } = required(wire);
  return {
    model,
    reasoningEffort,
    serviceTier,
    permissionMode: parse(permissionSchema, permissionMode),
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
    createdAt: formatTimestamp(createdAt),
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
