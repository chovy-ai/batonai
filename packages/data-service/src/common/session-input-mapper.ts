import type {
  Queue as WireQueue,
  Settings as WireSettings,
  Submission as WireSubmission,
} from '@batonai/proto/daemon/v1/agent-conversation';
import { formatTimestamp } from './agent-event-mapper';
import { permissionSchema, submissionStatus, submitItemSchema } from './agent-event-schema';
import { conversationFields } from './conversation-fields';
import { decodeJson, parse, required, sequence } from './daemon-response';
import type { Queue, Settings, Submission, SubmitItem } from './session-types';

export function mapSettings(wire: WireSettings | undefined): Settings {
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
  const { revision, paused, reason, submissionIds, prioritySubmissionId, hiddenCount } =
    required(wire);
  return {
    revision: sequence(revision),
    paused,
    hiddenCount,
    reason: reason && { code: reason.code, msg: reason.msg },
    submissionIds,
    prioritySubmissionId: prioritySubmissionId || undefined,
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
    mentions: item.mentions?.length ? item.mentions : undefined,
    model: item.model,
    [conversationFields.reasoningEffort]: item.reasoningEffort,
    [conversationFields.serviceTier]: item.serviceTier,
    [conversationFields.permissionMode]: item.permissionMode,
  });
}
