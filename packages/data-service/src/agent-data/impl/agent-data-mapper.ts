import type { AgentInputSchema } from '@batonai/proto/daemon/v1/agent';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { z } from 'zod';
import { parseAgentResponse } from '../../common/agent-response';
import { agentSchema } from '../../common/agent-schema';
import { type Agent, AgentDataError, type AgentInput } from '../agent-data.interface';

const single = z.object({ agent: agentSchema });
const list = z.object({ agents: z.array(agentSchema) });

export function mapAgentData(data: unknown): Agent {
  return parseAgentResponse(single, data, AgentDataError).agent;
}

export function mapAgentsData(data: unknown): Agent[] {
  return parseAgentResponse(list, data, AgentDataError).agents;
}

export function encodeAgentInput(input: AgentInput): MessageInitShape<typeof AgentInputSchema> {
  const { customEnv, customArgs, conversationStarters, mcpConfig: mcp, ...fields } = input;
  return {
    ...fields,
    customEnv: customEnv === undefined ? undefined : { values: { ...customEnv } },
    customArgs: customArgs === undefined ? undefined : { values: [...customArgs] },
    conversationStarters:
      conversationStarters === undefined ? undefined : { values: [...conversationStarters] },
    mcpConfig:
      mcp === undefined
        ? undefined
        : {
            mcpServers: Object.fromEntries(
              Object.entries(mcp.mcpServers).map(([name, server]) => [
                name,
                { ...server, args: [...server.args], env: { ...server.env } },
              ]),
            ),
          },
  };
}
