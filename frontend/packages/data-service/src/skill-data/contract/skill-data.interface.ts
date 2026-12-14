import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { Provider } from '../../agent-conversation-data/contract/agent-conversation-data.interface';

export type SkillProvider = Provider | 'scripted';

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
  readonly agents: readonly { readonly agentId: string; readonly name: string }[];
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

/** Reads and changes skills through independent daemon requests. Invalid payloads reject with SkillDataError. Request failures propagate unchanged. */
export interface ISkillDataService extends BrandedService {
  listSkills(signal?: AbortSignal): Promise<ListedSkill[]>;
  getSkill(skillId: string, signal?: AbortSignal): Promise<Skill>;
  createSkill(name: string, description: string): Promise<Skill>;
  updateSkill(skillId: string, patch: SkillPatch): Promise<Skill>;
  deleteSkill(skillId: string): Promise<void>;
  listRuntimeSkills(provider: SkillProvider, signal?: AbortSignal): Promise<RuntimeSkill[]>;
}
export const ISkillDataService = createServiceId<ISkillDataService>()('skillDataService');
