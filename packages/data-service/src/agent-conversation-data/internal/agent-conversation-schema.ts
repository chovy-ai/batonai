import { z } from 'zod';
import {
  answerSchema,
  approvalSchema,
  eventSchema,
  fileEditKind,
  itemStatus,
  parseEventPayload,
  pathKind,
  permissionSchema,
  questionSchema,
  submitItemSchema,
} from '../../common/agent-event-schema';
import { conversationFields } from '../../common/conversation-fields';
import { providerSchema } from '../../common/daemon-response';

export {
  answerSchema,
  approvalSchema,
  fileEditKind,
  itemStatus,
  parseEventPayload,
  pathKind,
  permissionSchema,
  questionSchema,
  submitItemSchema,
};

const string = z.string();
const bool = z.boolean();
const sequence = z.int().nonnegative();
const timestamp = z.iso.datetime();
const optionalTime = z
  .union([timestamp, z.literal('')])
  .nullish()
  .transform((value) => value || undefined);

export const conversationStatus = z.enum(['idle', 'running']);
export const workspaceLookupProblem = z.enum(['missing', 'denied', 'ambiguous', 'incomplete']);
export const importStatus = z.enum(['imported', 'skipped', 'failed']);

const summarySchema = z
  .object({
    [conversationFields.conversationId]: string,
    version: sequence,
    provider: providerSchema,
    [conversationFields.agentId]: string.optional(),
    title: string,
    cwd: string,
    status: conversationStatus,
    archived: bool,
    pinned: bool.default(false),
    [conversationFields.queueCount]: sequence,
    [conversationFields.pendingInteractionCount]: sequence,
    [conversationFields.backgroundTasks]: sequence.optional(),
    [conversationFields.parentSessionId]: string.optional(),
    [conversationFields.createdAt]: timestamp,
    [conversationFields.lastTurnSentAt]: optionalTime,
    completion: z.object({ [conversationFields.turnId]: string, seq: sequence }).optional(),
    [conversationFields.readCompletionSeq]: sequence.default(0),
  })
  .transform((value) => ({
    conversationId: value.conversation_id,
    listSeq: value.version,
    provider: value.provider,
    title: value.title,
    cwd: value.cwd,
    status: value.status,
    archived: value.archived,
    pinned: value.pinned,
    queueCount: value.queue_count,
    pendingInteractionCount: value.pending_interaction_count,
    ...(value.background_tasks && { backgroundTasks: value.background_tasks }),
    parentSessionId: value.parent_session_id || undefined,
    lastMessagePreview: '',
    createdAt: value.created_at,
    updatedAt: value.last_turn_sent_at ?? value.created_at,
    lastTurnSentAt: value.last_turn_sent_at,
    completion: value.completion
      ? { turnId: value.completion.turn_id, seq: value.completion.seq }
      : undefined,
    readCompletionSeq: value.read_completion_seq,
  }));

export const listPush = z
  .discriminatedUnion('type', [
    z.object({
      type: z.literal('conversation.summaries'),
      conversations: z.array(summarySchema),
    }),
    z.object({
      type: z.literal('conversation.deleted'),
      [conversationFields.conversationId]: string,
    }),
  ])
  .transform((value) =>
    value.type === 'conversation.summaries'
      ? { type: value.type, listSeq: 0, conversations: value.conversations }
      : { type: value.type, listSeq: 0, conversationId: value.conversation_id },
  );

export const conversationPush = z
  .object({
    type: z.literal('conversation.events'),
    [conversationFields.conversationId]: string,
    [conversationFields.fromSeq]: sequence.optional(),
    [conversationFields.toSeq]: sequence,
    events: z.array(eventSchema).optional(),
  })
  .transform((value) => ({
    type: value.type,
    conversationId: value.conversation_id,
    fromSeq: value.from_seq,
    toSeq: value.to_seq,
    events: value.events,
  }));
