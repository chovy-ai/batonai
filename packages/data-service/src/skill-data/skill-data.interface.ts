import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { Agent, AgentProvider } from '../agent-data/agent-data.interface';

export interface SkillFile {
  readonly path: string;
  readonly content: string;
}

export interface Skill {
  readonly skillId: string;
  readonly name: string;
  readonly description: string;
  readonly content: string;
  readonly files: readonly SkillFile[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type SkillPatch = Partial<Pick<Skill, 'name' | 'description' | 'content' | 'files'>>;

export interface ListedSkill {
  readonly skill: Skill;
  readonly agents: readonly Pick<Agent, 'agentId' | 'name'>[];
}

export interface RuntimeSkill {
  readonly name: string;
  readonly description: string;
  readonly path: string;
}

export class SkillDataError extends Error {
  readonly kind = 'invalid-response';
  constructor(options?: ErrorOptions) {
    super('Invalid skill response', options);
  }
}

/** Reads and changes skills and agent assignments through independent daemon requests. Invalid payloads reject with SkillDataError. Request failures propagate unchanged. */
export interface ISkillDataService extends BrandedService {
  listSkills(signal?: AbortSignal): Promise<ListedSkill[]>;
  getSkill(skillId: string, signal?: AbortSignal): Promise<Skill>;
  createSkill(name: string, description: string): Promise<Skill>;
  updateSkill(skillId: string, patch: SkillPatch): Promise<Skill>;
  deleteSkill(skillId: string): Promise<void>;
  setAgentSkills(agentId: string, skillIds: readonly string[]): Promise<Agent>;
  setAgentSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<Agent>;
  setDisabledRuntimeSkills(agentId: string, names: readonly string[]): Promise<Agent>;
  listRuntimeSkills(provider: AgentProvider, signal?: AbortSignal): Promise<RuntimeSkill[]>;
}
export const ISkillDataService = createServiceId<ISkillDataService>()('skillDataService');
