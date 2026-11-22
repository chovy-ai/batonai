import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { AgentService } from '@batonai/proto/daemon/v1/agent';
import type {
  Agent,
  AgentInput,
  CreateAgentInput,
  IAgentDataService,
} from '../agent-data.interface';
import { encodeAgentInput, mapAgentData, mapAgentsData } from './agent-data-mapper';

export class AgentDataService extends Disposable implements IAgentDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async listAgents(archived: boolean, signal?: AbortSignal): Promise<Agent[]> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentsData(await client.listAgents({ archived }, { signal }));
  }

  async getAgent(agentId: string, signal?: AbortSignal): Promise<Agent> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.getAgent({ agentId }, { signal }));
  }

  async createAgent(input: CreateAgentInput): Promise<Agent> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.createAgent({ agent: encodeAgentInput(input) }));
  }

  async updateAgent(agentId: string, input: AgentInput): Promise<Agent> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.updateAgent({ agentId, agent: encodeAgentInput(input) }));
  }

  async archiveAgent(agentId: string): Promise<Agent> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.archiveAgent({ agentId }));
  }

  async restoreAgent(agentId: string): Promise<Agent> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.restoreAgent({ agentId }));
  }
}
