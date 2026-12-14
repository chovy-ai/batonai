import type {
  AgentInputSchema,
  Agent as WireAgent,
  McpConfig as WireMcpConfig,
} from '@batonai/proto/daemon/v1/agent';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { formatTimestamp } from '../../common/agent-event-mapper';
import { required } from '../../common/daemon-response';
import {
  AgentDataError,
  type AgentDefinition,
  type AgentInput,
  type AgentMcpConfig,
  type AgentProvider,
} from '../contract/agent-data.interface';

const VALID_PROVIDERS = new Set<string>(['claude', 'codex', 'antigravity', 'scripted']);

function parseAgentProvider(raw: string | undefined): AgentProvider | undefined {
  if (!raw) {
    return undefined;
  }
  if (!VALID_PROVIDERS.has(raw)) {
    throw new AgentDataError({ cause: `Unknown agent provider: ${raw}` });
  }
  return raw as AgentProvider;
}

function mapMcpConfig(wire: WireMcpConfig | undefined): AgentMcpConfig | undefined {
  if (!wire) {
    return undefined;
  }
  const mcpServers: Record<
    string,
    {
      readonly command: string;
      readonly args: readonly string[];
      readonly env: Readonly<Record<string, string>>;
      readonly url: string;
    }
  > = {};
  for (const [name, server] of Object.entries(wire.mcpServers)) {
    mcpServers[name] = {
      command: server.command,
      args: [...server.args],
      env: { ...server.env },
      url: server.url,
    };
  }
  return { mcpServers };
}

export function mapAgent(wire: WireAgent | undefined): AgentDefinition {
  let agent: WireAgent;
  try {
    agent = required(wire);
  } catch (cause) {
    throw new AgentDataError({ cause });
  }
  return {
    agentId: agent.agentId,
    name: agent.name,
    description: agent.description,
    avatar: agent.avatar || undefined,
    provider: parseAgentProvider(agent.provider),
    instructions: agent.instructions,
    model: agent.model || undefined,
    reasoningEffort: agent.reasoningEffort || undefined,
    serviceTier: agent.serviceTier || undefined,
    customEnv: { ...agent.customEnv },
    customArgs: [...agent.customArgs],
    mcpConfig: mapMcpConfig(agent.mcpConfig),
    disabledRuntimeSkills: [...agent.disabledRuntimeSkills],
    archivedAt: agent.archivedAt ? formatTimestamp(agent.archivedAt) : undefined,
    createdAt: formatTimestamp(agent.createdAt),
    updatedAt: formatTimestamp(agent.updatedAt),
    skills: agent.skills.map((s) => ({ skillId: s.skillId, enabled: s.enabled })),
  };
}

export function mapAgentData(wire: { readonly agent?: WireAgent } | undefined): AgentDefinition {
  if (!wire?.agent) {
    throw new AgentDataError();
  }
  return mapAgent(wire.agent);
}

export function mapAgentsData(
  wire: { readonly agents: readonly WireAgent[] } | undefined,
): AgentDefinition[] {
  if (!wire) {
    throw new AgentDataError();
  }
  return wire.agents.map(mapAgent);
}

export function encodeAgentInput(input: AgentInput): MessageInitShape<typeof AgentInputSchema> {
  return {
    name: input.name,
    description: input.description,
    avatar: input.avatar,
    provider: input.provider,
    instructions: input.instructions,
    model: input.model,
    reasoningEffort: input.reasoningEffort,
    serviceTier: input.serviceTier,
    customEnv: input.customEnv ? { values: { ...input.customEnv } } : undefined,
    customArgs: input.customArgs ? { values: [...input.customArgs] } : undefined,
    mcpConfig: input.mcpConfig
      ? {
          mcpServers: Object.fromEntries(
            Object.entries(input.mcpConfig.mcpServers).map(([name, server]) => [
              name,
              {
                command: server.command,
                args: [...server.args],
                env: { ...server.env },
                url: server.url,
              },
            ]),
          ),
        }
      : undefined,
  };
}
