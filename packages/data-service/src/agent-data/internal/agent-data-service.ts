import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { AgentService } from '@batonai/proto/daemon/v1/agent';
import { SkillService } from '@batonai/proto/daemon/v1/skill';
import type {
  AgentDefinition,
  AgentInput,
  IAgentDataService,
} from '../contract/agent-data.interface';
import { encodeAgentInput, mapAgentData, mapAgentsData } from './agent-data-mapper';

export class AgentDataService extends Disposable implements IAgentDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async listAgents(archived = false, signal?: AbortSignal): Promise<readonly AgentDefinition[]> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentsData(await client.listAgents({ archived }, { signal }));
  }

  async getAgent(agentId: string, signal?: AbortSignal): Promise<AgentDefinition> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.getAgent({ agentId }, { signal }));
  }

  async createAgent(input: AgentInput): Promise<AgentDefinition> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.createAgent({ agent: encodeAgentInput(input) }));
  }

  async updateAgent(agentId: string, input: AgentInput): Promise<AgentDefinition> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.updateAgent({ agentId, agent: encodeAgentInput(input) }));
  }

  async archiveAgent(agentId: string): Promise<AgentDefinition> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.archiveAgent({ agentId }));
  }

  async restoreAgent(agentId: string): Promise<AgentDefinition> {
    const client = await this.transport.createClient(AgentService);
    return mapAgentData(await client.restoreAgent({ agentId }));
  }

  async setAgentSkills(agentId: string, skillIds: readonly string[]): Promise<AgentDefinition> {
    const client = await this.transport.createClient(SkillService);
    return mapAgentData(await client.setAgentSkills({ agentId, skillIds: [...skillIds] }));
  }

  async setAgentSkillEnabled(
    agentId: string,
    skillId: string,
    enabled: boolean,
  ): Promise<AgentDefinition> {
    const client = await this.transport.createClient(SkillService);
    return mapAgentData(await client.setAgentSkillEnabled({ agentId, skillId, enabled }));
  }

  async setDisabledRuntimeSkills(
    agentId: string,
    disabledRuntimeSkills: readonly string[],
  ): Promise<AgentDefinition> {
    const client = await this.transport.createClient(SkillService);
    return mapAgentData(
      await client.setDisabledRuntimeSkills({
        agentId,
        disabledRuntimeSkills: [...disabledRuntimeSkills],
      }),
    );
  }
}
