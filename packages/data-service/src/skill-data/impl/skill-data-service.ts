import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { SkillService } from '@batonai/proto/daemon/v1/skill';
import type { Agent, AgentProvider } from '../../agent-data/agent-data.interface';
import type {
  ISkillDataService,
  ListedSkill,
  RuntimeSkill,
  Skill,
  SkillPatch,
} from '../skill-data.interface';
import {
  mapRuntimeSkills,
  mapSkillAssignment,
  mapSkillData,
  mapSkillsData,
} from './skill-data-mapper';

export class SkillDataService extends Disposable implements ISkillDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async listSkills(signal?: AbortSignal): Promise<ListedSkill[]> {
    const client = await this.transport.createClient(SkillService);
    return mapSkillsData(await client.listSkills({}, { signal }));
  }

  async getSkill(skillId: string, signal?: AbortSignal): Promise<Skill> {
    const client = await this.transport.createClient(SkillService);
    return mapSkillData(await client.getSkill({ skillId }, { signal }));
  }

  async createSkill(name: string, description: string): Promise<Skill> {
    const client = await this.transport.createClient(SkillService);
    return mapSkillData(await client.createSkill({ name, description }));
  }

  async updateSkill(skillId: string, { files, ...patch }: SkillPatch): Promise<Skill> {
    const client = await this.transport.createClient(SkillService);
    return mapSkillData(
      await client.updateSkill({
        skillId,
        ...patch,
        files: files === undefined ? undefined : { files: [...files] },
      }),
    );
  }

  async deleteSkill(skillId: string): Promise<void> {
    const client = await this.transport.createClient(SkillService);
    await client.deleteSkill({ skillId });
  }

  async setAgentSkills(agentId: string, skillIds: readonly string[]): Promise<Agent> {
    const client = await this.transport.createClient(SkillService);
    return mapSkillAssignment(await client.setAgentSkills({ agentId, skillIds: [...skillIds] }));
  }

  async setAgentSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<Agent> {
    const client = await this.transport.createClient(SkillService);
    return mapSkillAssignment(await client.setAgentSkillEnabled({ agentId, skillId, enabled }));
  }

  async setDisabledRuntimeSkills(agentId: string, names: readonly string[]): Promise<Agent> {
    const client = await this.transport.createClient(SkillService);
    return mapSkillAssignment(
      await client.setDisabledRuntimeSkills({ agentId, disabledRuntimeSkills: [...names] }),
    );
  }

  async listRuntimeSkills(provider: AgentProvider, signal?: AbortSignal): Promise<RuntimeSkill[]> {
    const client = await this.transport.createClient(SkillService);
    return mapRuntimeSkills(await client.listRuntimeSkills({ provider }, { signal }));
  }
}
