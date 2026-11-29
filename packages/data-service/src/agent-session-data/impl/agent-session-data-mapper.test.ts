import { readFileSync } from 'node:fs';

const fields = {
  agentSessionId: 'agent_session_id',
  hiddenCount: 'hidden_count',
  fromSeq: 'from_seq',
  toSeq: 'to_seq',
  submissionIds: 'submission_ids',
} as const;

import {
  AgentSessionEventSchema,
  AgentSessionSchema,
} from '@batonai/proto/daemon/v1/agent-session';
import { create } from '@bufbuild/protobuf';
import { expect, it } from 'vitest';
import { parse } from '../../common/daemon-response';
import { AgentSessionDataError } from '../agent-session-data.interface';
import { mapSession, mapSessionEvent, readAgentSession } from './agent-session-data-mapper';
import { sessionListPushSchema, sessionPushSchema } from './agent-session-data-schema';

it('maps agent session settings and validates sources and sequence precision', () => {
  const wire = create(AgentSessionSchema, {
    agentSessionId: 'chat',
    agentId: 'agent',
    provider: 'codex',
    source: 'chat',
    settings: { permissionMode: 'default' },
    createdAt: { seconds: 1n },
    updatedAt: { seconds: 2n },
    lastSeq: 4n,
  });
  expect(readAgentSession(() => mapSession(wire))).toMatchObject({
    agentSessionId: 'chat',
    source: 'chat',
    activeTurnId: undefined,
    settings: { permissionMode: 'default' },
    lastSeq: 4,
  });
  expect(() => readAgentSession(() => mapSession({ ...wire, source: 'unknown' }))).toThrow(
    AgentSessionDataError,
  );
  expect(() => readAgentSession(() => mapSession({ ...wire, lastSeq: 9007199254740992n }))).toThrow(
    AgentSessionDataError,
  );
});

it('maps shared queue events with hidden counts and preserves push sequence bounds', () => {
  const event = create(AgentSessionEventSchema, {
    seq: 5n,
    type: 'queue.updated',
    createdAt: { seconds: 1n },
    payload: JSON.stringify({
      revision: 2,
      paused: true,
      [fields.submissionIds]: ['wake'],
      [fields.hiddenCount]: 1,
    }),
  });
  expect(readAgentSession(() => mapSessionEvent(event))).toMatchObject({
    seq: 5,
    type: 'queue.updated',
    payload: { hiddenCount: 1, submissionIds: ['wake'], paused: true },
  });
  expect(
    readAgentSession(() =>
      parse(sessionPushSchema, {
        type: 'agent_session.events',
        [fields.agentSessionId]: 'chat',
        [fields.fromSeq]: 4,
        [fields.toSeq]: 7,
      }),
    ),
  ).toEqual({
    type: 'agent_session.events',
    agentSessionId: 'chat',
    fromSeq: 4,
    toSeq: 7,
    events: undefined,
  });
  expect(() =>
    readAgentSession(() =>
      parse(sessionPushSchema, { type: 'agent_session.events', [fields.agentSessionId]: 'chat' }),
    ),
  ).toThrow(AgentSessionDataError);
});

it('decodes a summary emitted from the Go agent Session contract', () => {
  const value = JSON.parse(
    readFileSync(
      new URL('../../../../../samples/agent-session/sessions-push.json', import.meta.url),
      'utf8',
    ),
  );
  expect(readAgentSession(() => parse(sessionListPushSchema, value))).toMatchObject({
    type: 'agent_sessions.updated',
    listSeq: 7,
    sessions: [
      {
        agentSessionId: 'agent-chat',
        agentId: 'reviewer',
        source: 'chat',
        activeTurnId: 'turn',
        lastSeq: 9,
        pendingInteractions: 1,
        createdAt: '2026-11-29T00:00:00.123456789Z',
        settings: { model: 'model', permissionMode: 'default' },
      },
    ],
  });
});
