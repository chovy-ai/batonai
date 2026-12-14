import { AgentSchema } from '@batonai/proto/daemon/v1/agent';
import { create } from '@bufbuild/protobuf';
import { timestampFromDate } from '@bufbuild/protobuf/wkt';
import { describe, expect, it } from 'vitest';
import { AGENT_ROUTER_ID, AgentDataError } from '../contract/agent-data.interface';
import { encodeAgentInput, mapAgentData, mapAgentsData } from './agent-data-mapper';

const ts = timestampFromDate(new Date('2026-12-13T10:00:00.000Z'));

describe('agent-data-mapper', () => {
  it('maps built-in router agent without provider and preset workers with skills', () => {
    const router = create(AgentSchema, {
      agentId: AGENT_ROUTER_ID,
      name: 'Router',
      description: 'Built-in assistant',
      instructions: 'Be helpful.',
      createdAt: ts,
      updatedAt: ts,
    });
    const worker = create(AgentSchema, {
      agentId: 'worker-1',
      name: 'Reviewer',
      description: 'Code review worker',
      provider: 'codex',
      model: 'gpt-5-codex',
      reasoningEffort: 'high',
      instructions: 'Review diffs carefully.',
      skills: [{ skillId: 'skill-1', enabled: true }],
      createdAt: ts,
      updatedAt: ts,
    });

    const mapped = mapAgentsData({ agents: [router, worker] });
    expect(mapped).toHaveLength(2);
    expect(mapped[0]).toMatchObject({
      agentId: 'router',
      provider: undefined,
      instructions: 'Be helpful.',
      skills: [],
    });
    expect(mapped[1]).toMatchObject({
      agentId: 'worker-1',
      provider: 'codex',
      model: 'gpt-5-codex',
      reasoningEffort: 'high',
      skills: [{ skillId: 'skill-1', enabled: true }],
    });
  });

  it('rejects unknown providers and missing payloads with AgentDataError', () => {
    expect(() => mapAgentData(undefined)).toThrow(AgentDataError);
    const bad = create(AgentSchema, {
      agentId: 'bad',
      name: 'Bad',
      provider: 'unknown-provider',
      createdAt: ts,
      updatedAt: ts,
    });
    expect(() => mapAgentData({ agent: bad })).toThrow(AgentDataError);
  });

  it('encodes AgentInput preserving omitted fields for partial updates', () => {
    expect(encodeAgentInput({ instructions: 'Updated only' })).toEqual({
      name: undefined,
      description: undefined,
      avatar: undefined,
      provider: undefined,
      instructions: 'Updated only',
      model: undefined,
      reasoningEffort: undefined,
      serviceTier: undefined,
      customEnv: undefined,
      customArgs: undefined,
      mcpConfig: undefined,
    });
  });
});
