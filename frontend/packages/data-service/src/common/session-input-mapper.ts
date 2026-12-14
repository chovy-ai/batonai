import type {
  Queue as WireQueue,
  Settings as WireSettings,
  Submission as WireSubmission,
} from '@batonai/proto/daemon/v1/agent-conversation';
import { formatTimestamp } from './agent-event-mapper';
import { permissionSchema, submissionStatus, submitInputSchema } from './agent-event-schema';
import { encodeAttachment } from './attachment';
import { conversationFields } from './conversation-fields';
import { decodeJson, parse, required, sequence } from './daemon-response';
import type { Queue, Settings, Submission, SubmitInput } from './session-types';

export function mapSettings(wire: WireSettings | undefined): Settings {
  const { model, reasoningEffort, speed, permissionMode } = required(wire);
  return {
    model,
    reasoningEffort,
    speed,
    permissionMode: parse(permissionSchema, permissionMode),
  };
}

export function mapSubmission(wire: WireSubmission | undefined): Submission {
  const { submissionId, status, input, createdAt, clientRequestId } = required(wire);
  return {
    submissionId,
    clientRequestId: clientRequestId || undefined,
    status: parse(submissionStatus, status),
    input: parse(submitInputSchema, decodeJson(input)),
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

export function encodeInput(item: SubmitInput): string {
  return JSON.stringify({
    text: item.text,
    attachments: item.attachments.map(encodeAttachment),
    references: item.references?.length ? item.references : undefined,
    mentions: item.mentions?.length ? item.mentions : undefined,
    model: item.model,
    [conversationFields.reasoningEffort]: item.reasoningEffort,
    [conversationFields.speed]: item.speed,
    [conversationFields.permissionMode]: item.permissionMode,
  });
}
