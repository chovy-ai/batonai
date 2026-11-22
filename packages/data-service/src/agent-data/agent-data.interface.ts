import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { Provider } from '../agent-conversation-data/agent-conversation-data.interface';

export type AgentProvider = Provider | 'scripted';

export interface McpServer {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
  readonly url: string;
}

export interface McpConfig {
  readonly mcpServers: Readonly<Record<string, McpServer>>;
}

export interface ConversationStarter {
  readonly label: string;
  readonly prompt: string;
}

export interface Agent {
  readonly agentId: string;
  readonly name: string;
  readonly description: string;
  readonly avatar?: string;
  readonly provider: AgentProvider;
  readonly instructions: string;
  readonly model?: string;
  readonly reasoningEffort?: string;
  readonly serviceTier?: string;
  readonly permissionMode: string;
  readonly customEnv: Readonly<Record<string, string>>;
  readonly customArgs: readonly string[];
  readonly mcpConfig?: McpConfig;
  readonly conversationStarters: readonly ConversationStarter[];
  readonly disabledRuntimeSkills: readonly string[];
  readonly archivedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly skills: readonly { readonly skillId: string; readonly enabled: boolean }[];
}

export type AgentInput = Partial<
  Omit<
    Agent,
    'agentId' | 'archivedAt' | 'createdAt' | 'updatedAt' | 'skills' | 'disabledRuntimeSkills'
  >
>;
export type CreateAgentInput = AgentInput & Required<Pick<AgentInput, 'name' | 'provider'>>;

export class AgentDataError extends Error {
  readonly kind = 'invalid-response';
  constructor(options?: ErrorOptions) {
    super('Invalid agent response', options);
  }
}

/** Reads and changes daemon agent definitions. Requests can run concurrently. Request failures propagate unchanged, and invalid payloads reject with AgentDataError. */
export interface IAgentDataService extends BrandedService {
  listAgents(archived: boolean, signal?: AbortSignal): Promise<Agent[]>;
  getAgent(agentId: string, signal?: AbortSignal): Promise<Agent>;
  createAgent(input: CreateAgentInput): Promise<Agent>;
  updateAgent(agentId: string, input: AgentInput): Promise<Agent>;
  archiveAgent(agentId: string): Promise<Agent>;
  restoreAgent(agentId: string): Promise<Agent>;
}
export const IAgentDataService = createServiceId<IAgentDataService>()('agentDataService');
