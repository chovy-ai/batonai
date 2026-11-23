import { z } from 'zod';
import { conversationFields } from '../../common/conversation-fields';
import { parse, providerSchema } from '../../common/daemon-response';
import { fileRefSchema } from '../../common/file-ref';
import type { ConversationEvent } from '../agent-conversation-data.interface';

const number = z.number();
const string = z.string();
const bool = z.boolean();
const sequence = z.int().nonnegative();
const timestamp = z.iso.datetime();
const optionalTime = z
  .union([timestamp, z.literal('')])
  .nullish()
  .transform((value) => value || undefined);
export const permissionSchema = z.enum(['default', 'auto', 'full_access']);
export const conversationStatus = z.enum(['idle', 'running']);
export const messageRole = z.enum(['user', 'assistant']);
export const messageKind = z.enum(['delegation']);
const optionalMessageKind = z.union([messageKind, z.literal('')]).optional();
export const turnStatus = z.enum(['running', 'completed', 'interrupted', 'failed']);
export const submissionStatus = z.enum(['queued', 'attached', 'removed']);
export const interactionKind = z.enum(['approval', 'question']);
export const answerStatus = z.enum(['approved', 'declined', 'answered', 'cancelled']);
export const interactionStatus = z.union([z.literal('pending'), answerStatus]);
export const workspaceLookupProblem = z.enum(['missing', 'denied', 'ambiguous', 'incomplete']);

export const pathKind = z.enum(['file', 'directory']);
const itemKind = z.enum([
  'assistant_text',
  'reasoning',
  'command',
  'file_change',
  'tool_call',
  'image',
  'compaction',
  'background_task',
  'delegation',
  'error',
]);

const reason = z.object({ code: z.int(), msg: string });
const optionalReason = reason.nullish().transform((value) => value ?? undefined);
const settings = z.object({
  model: string,
  [conversationFields.reasoningEffort]: string,
  [conversationFields.serviceTier]: string,
  [conversationFields.permissionMode]: permissionSchema,
});
const settingsPatch = settings.partial().transform((value) => ({
  ...(value.model !== undefined && { model: value.model }),
  ...(value.reasoning_effort !== undefined && { reasoningEffort: value.reasoning_effort }),
  ...(value.service_tier !== undefined && { serviceTier: value.service_tier }),
  ...(value.permission_mode !== undefined && { permissionMode: value.permission_mode }),
}));
const usage = z
  .object({
    [conversationFields.inputTokens]: sequence,
    [conversationFields.cachedInputTokens]: sequence,
    [conversationFields.outputTokens]: sequence,
    [conversationFields.reasoningTokens]: sequence,
    [conversationFields.costUsd]: number,
  })
  .transform((value) => ({
    inputTokens: value.input_tokens,
    cachedInputTokens: value.cached_input_tokens,
    outputTokens: value.output_tokens,
    reasoningTokens: value.reasoning_tokens,
    costUsd: value.cost_usd,
  }));

const pathRef = z.object({ path: string, kind: pathKind });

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

export const messageSchema = z
  .object({
    [conversationFields.messageId]: string,
    [conversationFields.turnId]: string,
    role: messageRole,
    [conversationFields.submissionId]: string,
    text: string,
    files: z.array(fileRefSchema),
    paths: z.array(pathRef),
    steered: bool,
    [conversationFields.createdAt]: timestamp,
    kind: optionalMessageKind,
  })
  .transform((value) => ({
    messageId: value.message_id,
    turnId: value.turn_id,
    role: value.role,
    submissionId: value.submission_id,
    text: value.text,
    files: value.files,
    paths: value.paths,
    steered: value.steered,
    createdAt: value.created_at,
    ...(value.kind && { kind: value.kind }),
  }));

export const turnSchema = z
  .object({
    [conversationFields.turnId]: string,
    index: sequence,
    status: turnStatus,
    reason: optionalReason,
    usage: usage.nullish(),
    [conversationFields.startedAt]: timestamp,
    [conversationFields.completedAt]: optionalTime,
  })
  .transform((value) => ({
    turnId: value.turn_id,
    index: value.index,
    status: value.status,
    reason: value.reason,
    usage: value.usage ?? undefined,
    startedAt: value.started_at,
    completedAt: value.completed_at,
  }));

export const approvalSchema = z.object({
  tool: string,
  command: string,
  cwd: string,
  paths: z.array(string),
  reason: string,
  input: z.unknown(),
});
export const questionSchema = z.object({
  questions: z.array(
    z
      .object({
        id: string,
        header: string,
        text: string,
        options: z.array(z.object({ label: string, description: string })),
        [conversationFields.multiSelect]: bool,
        [conversationFields.allowOther]: bool,
        secret: bool,
      })
      .transform((value) => ({
        id: value.id,
        header: value.header,
        text: value.text,
        options: value.options,
        multiSelect: value.multi_select,
        allowOther: value.allow_other,
        secret: value.secret,
      })),
  ),
});
export const answerSchema = z
  .object({
    scope: z.union([z.literal('once'), z.literal('session'), z.literal('')]).optional(),
    answers: z.record(string, z.array(string)).nullish(),
    msg: string.optional(),
  })
  .transform((value) => ({
    scope: value.scope || undefined,
    answers: value.answers ?? undefined,
    msg: value.msg,
  }));

export const interactionSchema = z
  .object({
    [conversationFields.interactionId]: string,
    [conversationFields.turnId]: string,
    [conversationFields.itemId]: string,
    kind: interactionKind,
    status: interactionStatus,
    detached: bool,
    [conversationFields.createdAt]: timestamp,
    [conversationFields.resolvedAt]: optionalTime,
    request: z.unknown(),
    answer: answerSchema.nullish(),
  })
  .transform((value) => ({
    interactionId: value.interaction_id,
    turnId: value.turn_id,
    itemId: value.item_id || undefined,
    kind: value.kind,
    status: value.status,
    detached: value.detached,
    createdAt: value.created_at,
    resolvedAt: value.resolved_at,
    request:
      value.kind === 'approval'
        ? parse(approvalSchema, value.request)
        : parse(questionSchema, value.request),
    answer:
      value.answer && value.status !== 'pending'
        ? { ...value.answer, status: value.status }
        : undefined,
  }));

export const conversationReferenceSchema = z.object({
  kind: z.literal('session'),
  id: z.string(),
  label: z.string(),
  offset: z.number().int().nonnegative(),
});

export const submitItemSchema = z
  .object({
    text: string,
    files: z.array(fileRefSchema),
    paths: z.array(pathRef),
    references: z.array(conversationReferenceSchema).optional(),
    model: string.nullish(),
    [conversationFields.reasoningEffort]: string.nullish(),
    [conversationFields.serviceTier]: string.nullish(),
    [conversationFields.permissionMode]: permissionSchema.nullish(),
    kind: optionalMessageKind,
    [conversationFields.childConversationId]: string.optional(),
  })
  .transform((value) => ({
    text: value.text,
    files: value.files,
    paths: value.paths,
    ...(value.references?.length && { references: value.references }),
    ...(value.model !== undefined && { model: value.model }),
    ...(value.reasoning_effort !== undefined && { reasoningEffort: value.reasoning_effort }),
    ...(value.service_tier !== undefined && { serviceTier: value.service_tier }),
    ...(value.permission_mode !== undefined && { permissionMode: value.permission_mode }),
    ...(value.kind && { kind: value.kind }),
    ...(value.child_conversation_id && { childConversationId: value.child_conversation_id }),
  }));

const submission = z
  .object({
    [conversationFields.submissionId]: string,
    [conversationFields.clientRequestId]: string.optional(),
    status: submissionStatus,
    [conversationFields.messageId]: string,
    item: submitItemSchema,
    [conversationFields.createdAt]: timestamp,
  })
  .transform((value) => ({
    submissionId: value.submission_id,
    clientRequestId: value.client_request_id || undefined,
    status: value.status,
    messageId: value.message_id || undefined,
    item: value.item,
    createdAt: value.created_at,
  }));

const queue = z
  .object({
    revision: sequence,
    paused: bool,
    reason: optionalReason,
    [conversationFields.submissionIds]: z.array(string),
    [conversationFields.prioritySubmissionId]: string.optional(),
  })
  .transform((value) => ({
    revision: value.revision,
    paused: value.paused,
    reason: value.reason,
    submissionIds: value.submission_ids,
    prioritySubmissionId: value.priority_submission_id || undefined,
  }));

export const itemStatus = z.enum(['in_progress', 'completed', 'failed', 'declined', 'cancelled']);
export const importStatus = z.enum(['imported', 'skipped', 'failed']);
export const fileEditKind = z.enum(['add', 'delete', 'update', 'move']);

const item = z.object({
  [conversationFields.itemId]: string,
  kind: itemKind,
  status: itemStatus,
  [conversationFields.parentItemId]: string.optional(),
  text: string.optional(),
  command: string.optional(),
  cwd: string.optional(),
  output: string.optional(),
  [conversationFields.exitCode]: z.int().optional(),
  [conversationFields.durationMs]: sequence.optional(),
  [conversationFields.elapsedMs]: sequence.optional(),
  input: z.unknown().optional(),
  result: z.unknown().optional(),
  changes: z
    .array(
      z
        .object({
          path: string,
          kind: fileEditKind,
          [conversationFields.movePath]: string.optional(),
          diff: string.optional(),
          evidence: string.optional(),
        })
        .transform(({ move_path: movePath, ...change }) => ({ ...change, movePath })),
    )
    .optional(),
  [conversationFields.changesIncomplete]: bool.optional(),
  tool: string.optional(),
  server: string.optional(),
  [conversationFields.mimeType]: string.optional(),
  [conversationFields.fileId]: string.optional(),
  error: reason.optional(),
  [conversationFields.sessionId]: string.optional(),
  owner: z.object({ kind: string, id: string }).optional(),
  provider: string.optional(),
});

type WireItem = Partial<z.output<typeof item>>;
function itemFields(value: WireItem) {
  const {
    [conversationFields.itemId]: itemId,
    [conversationFields.parentItemId]: parentItemId,
    [conversationFields.exitCode]: exitCode,
    [conversationFields.durationMs]: durationMs,
    [conversationFields.elapsedMs]: elapsedMs,
    [conversationFields.changesIncomplete]: changesIncomplete,
    [conversationFields.mimeType]: mimeType,
    [conversationFields.fileId]: fileId,
    [conversationFields.sessionId]: sessionId,
    ...unchanged
  } = value;
  return {
    ...unchanged,
    ...(itemId !== undefined && { itemId }),
    ...(parentItemId !== undefined && { parentItemId }),
    ...(exitCode !== undefined && { exitCode }),
    ...(durationMs !== undefined && { durationMs }),
    ...(elapsedMs !== undefined && { elapsedMs }),
    ...(changesIncomplete !== undefined && { changesIncomplete }),
    ...(mimeType !== undefined && { mimeType }),
    ...(fileId !== undefined && { fileId }),
    ...(sessionId !== undefined && { sessionId }),
  };
}

const eventPayload = z.discriminatedUnion('type', [
  z.object({ type: z.literal('message.created'), payload: messageSchema }),
  z.object({ type: z.enum(['turn.started', 'turn.completed']), payload: turnSchema }),
  z.object({
    type: z.enum(['item.started', 'item.completed']),
    payload: item.transform((value) => ({
      ...itemFields(value),
      itemId: value.item_id,
      kind: value.kind,
      status: value.status,
    })),
  }),
  z.object({ type: z.literal('item.updated'), payload: item.partial().transform(itemFields) }),
  z.object({
    type: z.literal('item.delta'),
    payload: z.object({ field: z.enum(['text', 'output']), text: string }),
  }),
  z.object({
    type: z.enum(['interaction.requested', 'interaction.resolved']),
    payload: interactionSchema,
  }),
  z.object({ type: z.literal('queue.updated'), payload: queue }),
  z.object({ type: z.literal('submission.updated'), payload: submission }),
  z.object({
    type: z.literal('conversation.updated'),
    payload: z.object({
      title: string.optional(),
      cwd: string.optional(),
      archived: bool.optional(),
      pinned: bool.optional(),
      settings: settingsPatch.optional(),
    }),
  }),
  z.object({ type: z.literal('conversation.resources_changed'), payload: z.unknown() }),
]);

export function parseEventPayload(type: string, payload: unknown) {
  return parse(eventPayload, { type, payload });
}

const eventSchema = z
  .object({
    seq: sequence,
    [conversationFields.turnId]: string,
    [conversationFields.turnSeq]: sequence,
    [conversationFields.itemId]: string,
    final: bool,
    [conversationFields.createdAt]: timestamp,
    [conversationFields.firstSeq]: sequence,
    [conversationFields.firstAt]: optionalTime,
    type: string,
    payload: z.unknown(),
  })
  .transform(
    (value): ConversationEvent => ({
      seq: value.seq,
      turnId: value.turn_id,
      turnSeq: value.turn_seq,
      itemId: value.item_id,
      final: value.final,
      createdAt: value.created_at,
      firstSeq: value.first_seq,
      firstAt: value.first_at ?? '',
      ...parseEventPayload(value.type, value.payload),
    }),
  );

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
