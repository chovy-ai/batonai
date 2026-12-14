import { z } from 'zod';
import { parseAgentResponse, timestamp } from '../../common/agent-response';
import {
  type ListedSkill,
  type RuntimeSkill,
  type Skill,
  SkillDataError,
} from '../contract/skill-data.interface';

const string = z.string();
const skill = z.object({
  skillId: string.min(1),
  name: string,
  description: string,
  content: string,
  files: z.array(z.object({ path: string, content: string })),
  createdAt: timestamp,
  updatedAt: timestamp,
});
const single = z.object({ skill });
const list = z.object({
  skills: z.array(
    z.object({
      skill,
      agents: z.array(z.object({ agentId: string.min(1), name: string })),
    }),
  ),
});
const runtime = z.object({
  skills: z.array(z.object({ name: string, description: string, path: string })),
});

export function mapSkillData(data: unknown): Skill {
  return parseAgentResponse(single, data, SkillDataError).skill;
}
export function mapSkillsData(data: unknown): ListedSkill[] {
  return parseAgentResponse(list, data, SkillDataError).skills;
}
export function mapRuntimeSkills(data: unknown): RuntimeSkill[] {
  return parseAgentResponse(runtime, data, SkillDataError).skills;
}
