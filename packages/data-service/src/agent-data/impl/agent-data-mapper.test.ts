import { readFileSync } from 'node:fs';
import { AgentInputSchema, GetAgentResponseSchema } from '@batonai/proto/daemon/v1/agent';
import { create, fromJsonString, toJson } from '@bufbuild/protobuf';
import { expect, it } from 'vitest';
import { AgentDataError } from '../agent-data.interface';
import { encodeAgentInput, mapAgentData, mapAgentsData } from './agent-data-mapper';

it('maps the agent payload from snake_case without changing map keys', () => {
  const json = readFileSync(
    new URL('../../../../../samples/agent/get-agent-response.json', import.meta.url),
    'utf8',
  );
  const { data } = fromJsonString(GetAgentResponseSchema, json);
  const agent = mapAgentData(data);
  expect(agent).toMatchObject({
    agentId: 'agent-1',
    reasoningEffort: 'high',
    serviceTier: 'fast',
    permissionMode: 'default',
    archivedAt: '2026-11-22T12:02:00Z',
    customEnv: { USER_VALUE: 'test' },
    conversationStarters: [{ label: '评审', prompt: '请评审当前变更。' }],
    disabledRuntimeSkills: ['review'],
    skills: [{ skillId: 'skill-1', enabled: false }],
  });
  expect(agent.mcpConfig?.mcpServers.local_tools).toMatchObject({
    env: { MODE: 'local' },
    url: '',
  });
  expect(mapAgentsData({ agents: [data?.agent] })).toEqual([agent]);
  expect(() => mapAgentData(undefined)).toThrow(AgentDataError);
  expect(() => mapAgentData({ agent: { ...data?.agent, createdAt: undefined } })).toThrow(
    AgentDataError,
  );
});

it('encodes patch presence for empty and omitted groups', () => {
  const input = create(
    AgentInputSchema,
    encodeAgentInput({
      name: 'A',
      customEnv: {},
      customArgs: [],
      mcpConfig: { mcpServers: {} },
      conversationStarters: [],
      model: '',
    }),
  );
  const wire = toJson(AgentInputSchema, input, { useProtoFieldName: true });
  expect(wire).toEqual(
    Object.fromEntries([
      ['name', 'A'],
      ['custom_env', {}],
      ['custom_args', {}],
      ['mcp_config', {}],
      ['conversation_starters', {}],
      ['model', ''],
    ]),
  );
  expect(input.description).toBeUndefined();
  expect(encodeAgentInput({ name: 'A' }).customEnv).toBeUndefined();
});
