import { z } from 'zod';
import { eventSchema, permissionSchema } from '../../common/agent-event-schema';
import { agentProvider } from '../../common/agent-response';
import { conversationFields as fields } from '../../common/conversation-fields';

const names = {
  agentId: 'agent_id',
  agentSessionId: 'agent_session_id',
  activeTurnId: 'active_turn_id',
  lastSeq: 'last_seq',
  pendingInteractions: 'pending_interactions',
} as const;
const count = z.int().nonnegative();
export const sessionSource = z.enum(['chat', 'delegation', 'im']);
const settings = z
  .object({
    model: z.string(),
    [fields.reasoningEffort]: z.string(),
    [fields.serviceTier]: z.string(),
    [fields.permissionMode]: permissionSchema,
  })
  .transform((value) => ({
    model: value.model,
    reasoningEffort: value.reasoning_effort,
    serviceTier: value.service_tier,
    permissionMode: value.permission_mode,
  }));
export const sessionSchema = z
  .object({
    [names.agentSessionId]: z.string().min(1),
    [names.agentId]: z.string().min(1),
    title: z.string(),
    archived: z.boolean(),
    [fields.lastMessagePreview]: z.string(),
    [fields.listSeq]: count,
    [fields.createdAt]: z.iso.datetime(),
    [fields.updatedAt]: z.iso.datetime(),
    provider: agentProvider,
    cwd: z.string(),
    settings,
    [names.activeTurnId]: z.string(),
    [names.lastSeq]: count,
    [names.pendingInteractions]: count,
    source: sessionSource,
  })
  .transform((value) => ({
    agentSessionId: value.agent_session_id,
    agentId: value.agent_id,
    title: value.title,
    archived: value.archived,
    lastMessagePreview: value.last_message_preview,
    listSeq: value.list_seq,
    createdAt: value.created_at,
    updatedAt: value.updated_at,
    provider: value.provider,
    cwd: value.cwd,
    settings: value.settings,
    activeTurnId: value.active_turn_id || undefined,
    lastSeq: value.last_seq,
    pendingInteractions: value.pending_interactions,
    source: value.source,
  }));
export const sessionListPushSchema = z
  .discriminatedUnion('type', [
    z.object({
      type: z.literal('agent_sessions.updated'),
      sessions: z.array(sessionSchema),
      [fields.listSeq]: count,
    }),
    z.object({
      type: z.literal('agent_session.deleted'),
      [names.agentId]: z.string(),
      [names.agentSessionId]: z.string(),
      [fields.listSeq]: count,
    }),
  ])
  .transform((value) =>
    value.type === 'agent_sessions.updated'
      ? { type: value.type, sessions: value.sessions, listSeq: value.list_seq }
      : {
          type: value.type,
          agentId: value.agent_id,
          agentSessionId: value.agent_session_id,
          listSeq: value.list_seq,
        },
  );
export const sessionPushSchema = z
  .object({
    type: z.literal('agent_session.events'),
    [names.agentSessionId]: z.string(),
    [fields.fromSeq]: count.optional(),
    [fields.toSeq]: count,
    events: z.array(eventSchema).optional(),
  })
  .transform((value) => ({
    type: value.type,
    agentSessionId: value.agent_session_id,
    fromSeq: value.from_seq,
    toSeq: value.to_seq,
    events: value.events,
  }));
