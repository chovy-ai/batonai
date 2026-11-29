import type { ConversationEvent as WireConversationEvent } from '@batonai/proto/daemon/v1/agent-conversation';
import type {
  AgentSessionEvent as WireEvent,
  AgentSession as WireSession,
  AgentSessionTurn as WireTurn,
} from '@batonai/proto/daemon/v1/agent-session';
import {
  formatTimestamp,
  mapEvent,
  mapInteraction,
  mapMessage,
  mapTurn,
} from '../../common/agent-event-mapper';
import { agentProvider } from '../../common/agent-response';
import { parse, required, sequence } from '../../common/daemon-response';
import { mapSettings } from '../../common/session-input-mapper';
import type { TurnContent } from '../../common/session-types';
import { type AgentSession, AgentSessionDataError } from '../agent-session-data.interface';
import { sessionSource } from './agent-session-data-schema';

export function readAgentSession<T>(decode: () => T): T {
  try {
    return decode();
  } catch (cause) {
    throw new AgentSessionDataError({ cause });
  }
}
export function mapSession(wire: WireSession | undefined): AgentSession {
  const value = required(wire);
  if (!value.agentSessionId || !value.agentId || value.pendingInteractions < 0) {
    throw new AgentSessionDataError();
  }
  return {
    agentSessionId: value.agentSessionId,
    agentId: value.agentId,
    title: value.title,
    archived: value.archived,
    lastMessagePreview: value.lastMessagePreview,
    listSeq: sequence(value.listSeq),
    createdAt: formatTimestamp(value.createdAt),
    updatedAt: formatTimestamp(value.updatedAt),
    provider: parse(agentProvider, value.provider),
    cwd: value.cwd,
    settings: mapSettings(value.settings),
    activeTurnId: value.activeTurnId || undefined,
    lastSeq: sequence(value.lastSeq),
    pendingInteractions: value.pendingInteractions,
    source: parse(sessionSource, value.source),
  };
}
export function mapSessionEvent(wire: WireEvent) {
  // Both services expose the same durable event fields; protobuf's message name differs.
  const event: Omit<WireConversationEvent, '$typeName'> = wire;
  return mapEvent(event);
}
export function mapSessionTurn(wire: WireTurn): TurnContent {
  return {
    turn: mapTurn(required(wire.turn)),
    messages: wire.messages.map(mapMessage),
    events: wire.events.map(mapSessionEvent),
    interactions: wire.interactions.map(mapInteraction),
  };
}
