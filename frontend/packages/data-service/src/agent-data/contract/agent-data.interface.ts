import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { Provider } from '../../agent-conversation-data/contract/agent-conversation-data.interface';

export const AGENT_ROUTER_ID = 'router' as const;

export type AgentProvider = Provider | 'scripted';

export interface AgentSkillBinding {
  readonly skillId: string;
  readonly enabled: boolean;
}

export interface AgentMcpServer {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
  readonly url: string;
}

export interface AgentMcpConfig {
  readonly mcpServers: Readonly<Record<string, AgentMcpServer>>;
}

export interface AgentDefinition {
  readonly agentId: string;
  readonly name: string;
  readonly description: string;
  readonly avatar?: string;
  /** Absent on the built-in router assistant (provider is selected per conversation). */
  readonly provider?: AgentProvider;
  readonly instructions: string;
  readonly model?: string;
  readonly reasoningEffort?: string;
  readonly serviceTier?: string;
  readonly customEnv: Readonly<Record<string, string>>;
  readonly customArgs: readonly string[];
  readonly mcpConfig?: AgentMcpConfig;
  readonly disabledRuntimeSkills: readonly string[];
  readonly archivedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly skills: readonly AgentSkillBinding[];
}

export interface AgentInput {
  readonly name?: string;
  readonly description?: string;
  readonly avatar?: string;
  readonly provider?: AgentProvider;
  readonly instructions?: string;
  readonly model?: string;
  readonly reasoningEffort?: string;
  readonly serviceTier?: string;
  readonly customEnv?: Readonly<Record<string, string>>;
  readonly customArgs?: readonly string[];
  readonly mcpConfig?: AgentMcpConfig;
}

export class AgentDataError extends Error {
  readonly kind = 'invalid-response';
  constructor(options?: ErrorOptions) {
    super('Invalid agent response', options);
    this.name = 'AgentDataError';
  }
}

/** Reads and mutates agent definitions (including the built-in router assistant) and agent-skill bindings through daemon AgentService and SkillService RPCs. */
export interface IAgentDataService extends BrandedService {
  listAgents(archived?: boolean, signal?: AbortSignal): Promise<readonly AgentDefinition[]>;
  getAgent(agentId: string, signal?: AbortSignal): Promise<AgentDefinition>;
  createAgent(input: AgentInput): Promise<AgentDefinition>;
  updateAgent(agentId: string, input: AgentInput): Promise<AgentDefinition>;
  archiveAgent(agentId: string): Promise<AgentDefinition>;
  restoreAgent(agentId: string): Promise<AgentDefinition>;
  setAgentSkills(agentId: string, skillIds: readonly string[]): Promise<AgentDefinition>;
  setAgentSkillEnabled(
    agentId: string,
    skillId: string,
    enabled: boolean,
  ): Promise<AgentDefinition>;
  setDisabledRuntimeSkills(
    agentId: string,
    disabledRuntimeSkills: readonly string[],
  ): Promise<AgentDefinition>;
}

export const IAgentDataService = createServiceId<IAgentDataService>()('agentDataService');
