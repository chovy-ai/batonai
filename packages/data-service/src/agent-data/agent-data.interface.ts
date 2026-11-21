import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { Provider } from '../agent-conversation-data/agent-conversation-data.interface';

export interface Agent {
  provider: Provider;
  available: boolean;
  version: string;
  reason?: string;
}

export interface AgentModel {
  id: string;
  name: string;
  description: string;
  isDefault: boolean;
  reasoningEfforts: { id: string; description: string }[];
  defaultReasoningEffort: string;
  serviceTiers: { id: string; name: string; description: string }[];
}

/** Queries installed agents and model capabilities. Request failures propagate to the caller. */
export interface IAgentDataService extends BrandedService {
  listAgents(): Promise<Agent[]>;
  listModels(provider: Provider): Promise<AgentModel[]>;
}

export const IAgentDataService = createServiceId<IAgentDataService>()('agentDataService');
