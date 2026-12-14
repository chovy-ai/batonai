import { z } from 'zod';
import type { ConversationEvent } from '../agent-conversation-data/contract/agent-conversation-data.interface';
import { conversationFields } from './conversation-fields';
import { parse } from './daemon-response';
import { fileRefSchema } from './file-ref';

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
export const messageRole = z.enum(['user', 'assistant']);
export const messageKind = z.enum(['delegation']);
const optionalMessageKind = z.union([messageKind, z.literal('')]).optional();
export const turnStatus = z.enum(['running', 'completed', 'interrupted', 'failed']);
export const submissionStatus = z.enum(['queued', 'attached', 'removed']);
export const interactionKind = z.enum(['approval', 'question']);
const answerStatus = z.enum(['approved', 'declined', 'answered', 'cancelled']);
export const interactionStatus = z.union([z.literal('pending'), answerStatus]);
export const pathKind = z.enum(['file', 'directory']);
export const itemStatus = z.enum(['in_progress', 'completed', 'failed', 'declined', 'cancelled']);
export const fileEditKind = z.enum(['add', 'delete', 'update', 'move']);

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

export const pathRefSchema = z.object({ path: string, kind: pathKind });

export const messageSchema = z
  .object({
    [conversationFields.messageId]: string,
    [conversationFields.turnId]: string,
    seq: sequence.optional(),
    role: messageRole.default('user'),
    [conversationFields.submissionId]: string,
    text: string,
    files: z.array(fileRefSchema),
    paths: z.array(pathRefSchema),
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

const codexApprovalInput = z.object({
  threadId: z.string(),
  turnId: z.string(),
  itemId: z.string(),
  availableDecisions: z.array(z.unknown()).nullish(),
});

export const approvalSchema = z
  .object({
    tool: string,
    command: string,
    cwd: string,
    paths: z.array(string),
    reason: string,
    input: z.unknown(),
  })
  .transform((approval) => {
    if (approval.tool !== 'command' && approval.tool !== 'file_change') {
      return approval;
    }
    const input = codexApprovalInput.safeParse(approval.input);
    if (!input.success) {
      return approval;
    }
    const available = input.data.availableDecisions;
    const decisions = (
      [
        ['accept', 'once'],
        ['acceptForSession', 'session'],
        ['decline', 'declined'],
      ] as const
    )
      .filter(([decision]) => !available || available.includes(decision))
      .map(([, scope]) => scope);
    return { ...approval, decisions };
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

const conversationReferenceSchema = z.object({
  kind: z.literal('session'),
  id: z.string(),
  label: z.string(),
  offset: z.number().int().nonnegative(),
});

export const submitItemSchema = z
  .object({
    text: string,
    files: z.array(fileRefSchema),
    paths: z.array(pathRefSchema),
    references: z.array(conversationReferenceSchema).optional(),
    model: string.nullish(),
    [conversationFields.reasoningEffort]: string.nullish(),
    [conversationFields.serviceTier]: string.nullish(),
    [conversationFields.permissionMode]: permissionSchema.nullish(),
    kind: optionalMessageKind,
    mentions: z
      .array(z.object({ kind: z.enum(['provider', 'agent']), id: string, name: string }))
      .optional(),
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
    ...(value.mentions?.length && { mentions: value.mentions }),
  }));

const submission = z
  .object({
    [conversationFields.submissionId]: string,
    [conversationFields.clientRequestId]: string.optional(),
    status: submissionStatus,
    [conversationFields.messageId]: string.optional(),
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
    [conversationFields.hiddenCount]: sequence.optional(),
  })
  .transform((value) => ({
    revision: value.revision,
    paused: value.paused,
    reason: value.reason,
    submissionIds: value.submission_ids,
    prioritySubmissionId: value.priority_submission_id || undefined,
    hiddenCount: value.hidden_count ?? 0,
  }));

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
  z.object({ type: z.literal('session.updated'), payload: z.unknown() }),
]);

export function parseEventPayload(type: string, payload: unknown) {
  return parse(eventPayload, { type, payload });
}

export const sessionItemSchema = z
  .object({
    [conversationFields.itemId]: string,
    seq: sequence,
    [conversationFields.turnId]: string,
    kind: itemKind,
    status: itemStatus,
    payload: z.unknown(),
    [conversationFields.updatedAt]: timestamp,
  })
  .transform((value): ConversationEvent => {
    const type = value.status === 'in_progress' ? 'item.started' : 'item.completed';
    const parsed = parseEventPayload(type, value.payload);
    return {
      seq: value.seq,
      turnId: value.turn_id,
      turnSeq: 0,
      itemId: value.item_id,
      final: value.status !== 'in_progress',
      createdAt: value.updated_at,
      firstSeq: value.seq,
      firstAt: '',
      ...parsed,
    };
  });

export const eventSchema = z
  .object({
    seq: sequence,
    [conversationFields.turnId]: string,
    [conversationFields.turnSeq]: sequence.default(0),
    [conversationFields.itemId]: string,
    final: bool.default(false),
    [conversationFields.createdAt]: timestamp,
    [conversationFields.firstSeq]: sequence.default(0),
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
