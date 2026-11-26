import { z } from 'zod';
import {
  answerSchema,
  approvalSchema,
  eventSchema,
  fileEditKind,
  interactionKind,
  interactionSchema,
  interactionStatus,
  itemStatus,
  messageKind,
  messageRole,
  messageSchema,
  parseEventPayload,
  pathKind,
  permissionSchema,
  questionSchema,
  submissionStatus,
  submitItemSchema,
  turnSchema,
  turnStatus,
} from '../../common/agent-event-schema';
import { conversationFields } from '../../common/conversation-fields';
import { providerSchema } from '../../common/daemon-response';

export {
  answerSchema,
  approvalSchema,
  eventSchema,
  fileEditKind,
  interactionKind,
  interactionSchema,
  interactionStatus,
  itemStatus,
  messageKind,
  messageRole,
  messageSchema,
  parseEventPayload,
  pathKind,
  permissionSchema,
  questionSchema,
  submissionStatus,
  submitItemSchema,
  turnSchema,
  turnStatus,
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

export const summarySchema = z
  .object({
    [conversationFields.conversationId]: string,
    [conversationFields.listSeq]: sequence,
    provider: providerSchema,
    title: string,
    cwd: string,
    status: conversationStatus,
    archived: bool,
    pinned: bool.default(false),
    [conversationFields.projectId]: string.optional(),
    [conversationFields.queueCount]: sequence,
    [conversationFields.pendingInteractionCount]: sequence,
    [conversationFields.backgroundTasks]: sequence.optional(),
    [conversationFields.runningDelegations]: sequence.optional(),
    [conversationFields.parentConversationId]: string.optional(),
    [conversationFields.lastMessagePreview]: string,
    [conversationFields.createdAt]: timestamp,
    [conversationFields.updatedAt]: timestamp,
    [conversationFields.lastTurnSentAt]: optionalTime,
    completion: z.object({ [conversationFields.turnId]: string, seq: sequence }).optional(),
    [conversationFields.readCompletionSeq]: sequence.default(0),
    side: z
      .object({
        [conversationFields.sourceConversationId]: string,
        [conversationFields.sourceTurnId]: string.optional(),
        quote: string.optional(),
      })
      .optional(),
    fork: z
      .object({
        [conversationFields.sourceConversationId]: string,
        [conversationFields.sourceTurnId]: string,
      })
      .optional(),
  })
  .transform((value) => ({
    conversationId: value.conversation_id,
    listSeq: value.list_seq,
    provider: value.provider,
    title: value.title,
    cwd: value.cwd,
    status: value.status,
    archived: value.archived,
    pinned: value.pinned,
    projectId: value.project_id || undefined,
    queueCount: value.queue_count,
    pendingInteractionCount: value.pending_interaction_count,
    ...(value.background_tasks && { backgroundTasks: value.background_tasks }),
    ...(value.running_delegations && { runningDelegations: value.running_delegations }),
    parentConversationId: value.parent_conversation_id || undefined,
    lastMessagePreview: value.last_message_preview,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
    lastTurnSentAt: value.last_turn_sent_at,
    completion: value.completion
      ? { turnId: value.completion.turn_id, seq: value.completion.seq }
      : undefined,
    readCompletionSeq: value.read_completion_seq,
    side: value.side
      ? {
          sourceConversationId: value.side.source_conversation_id,
          sourceTurnId: value.side.source_turn_id || undefined,
          quote: value.side.quote || undefined,
        }
      : undefined,
    fork: value.fork && {
      sourceConversationId: value.fork.source_conversation_id,
      sourceTurnId: value.fork.source_turn_id,
    },
  }));

export const listPush = z
  .discriminatedUnion('type', [
    z.object({
      type: z.literal('conversation.summaries'),
      [conversationFields.listSeq]: sequence,
      conversations: z.array(summarySchema),
    }),
    z.object({
      type: z.literal('conversation.deleted'),
      [conversationFields.listSeq]: sequence,
      [conversationFields.conversationId]: string,
    }),
  ])
  .transform((value) =>
    value.type === 'conversation.summaries'
      ? { type: value.type, listSeq: value.list_seq, conversations: value.conversations }
      : { type: value.type, listSeq: value.list_seq, conversationId: value.conversation_id },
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
