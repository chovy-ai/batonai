import { z } from 'zod';
import { interactionSchema } from '../../common/agent-event-schema';
import { conversationFields as fields } from '../../common/conversation-fields';

const names = {
  agentId: 'agent_id',
  taskId: 'task_id',
  answeredBy: 'answered_by',
  grantUses: 'grant_uses',
  rootSessionId: 'root_session_id',
  runningChildren: 'running_children',
} as const;
export const targetKind = z.enum(['provider', 'agent']);
export const delegationStatus = z.enum([
  'queued',
  'running',
  'waiting_approval',
  'waiting_answer',
  'waiting_parent',
  'completed',
  'failed',
  'interrupted',
  'cancelled',
]);
export const questionRoute = z.enum(['parent', 'user']);
export const grantAction = z.enum(['command', 'file_change', 'tool']);
const count = z.int().nonnegative();
const owner = z
  .object({ id: z.string().min(1), [names.agentId]: z.string().optional() })
  .transform((value) => ({ id: value.id, agentId: value.agent_id || undefined }));
const target = z.object({
  kind: targetKind,
  id: z.string().min(1),
  name: z.string(),
  description: z.string().optional(),
});
const taskSchema = z
  .object({
    [names.taskId]: z.string().min(1),
    parent: owner,
    owner,
    target,
    title: z.string(),
    status: delegationStatus,
    rounds: count,
    depth: count.optional(),
    [names.rootSessionId]: z.string().optional(),
    [names.runningChildren]: count.optional(),
    interaction: interactionSchema.nullish(),
    question: z
      .object({
        route: questionRoute,
        note: z.string().optional(),
        [names.answeredBy]: z.union([questionRoute, z.literal('')]).optional(),
      })
      .nullish(),
    [fields.lastMessagePreview]: z.string(),
    [names.grantUses]: count,
    [fields.updatedAt]: z.iso.datetime(),
  })
  .transform((value) => ({
    taskId: value.task_id,
    parent: value.parent,
    owner: value.owner,
    target: value.target,
    title: value.title,
    status: value.status,
    rounds: value.rounds,
    depth: value.depth,
    rootSessionId: value.root_session_id || undefined,
    runningChildren: value.running_children,
    interaction: value.interaction ?? undefined,
    question: value.question
      ? {
          route: value.question.route,
          note: value.question.note || undefined,
          answeredBy: value.question.answered_by || undefined,
        }
      : undefined,
    lastMessagePreview: value.last_message_preview,
    grantUses: value.grant_uses,
    updatedAt: value.updated_at,
  }));
export const delegationPushSchema = z.object({
  type: z.literal('delegation_task.updated'),
  task: taskSchema,
});
