import { z } from 'zod';
import { parseAgentResponse, timestamp } from '../../common/agent-response';
import { agentSchema } from '../../common/agent-schema';
import {
  type ListedSkill,
  type RuntimeSkill,
  type Skill,
  SkillDataError,
} from '../skill-data.interface';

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
const assignment = z.object({ agent: agentSchema });
const runtime = z.object({
  skills: z.array(z.object({ name: string, description: string, path: string })),
});

export function mapSkillData(data: unknown): Skill {
  return parseAgentResponse(single, data, SkillDataError).skill;
}
export function mapSkillsData(data: unknown): ListedSkill[] {
  return parseAgentResponse(list, data, SkillDataError).skills;
}
export function mapSkillAssignment(data: unknown) {
  return parseAgentResponse(assignment, data, SkillDataError).agent;
}
export function mapRuntimeSkills(data: unknown): RuntimeSkill[] {
  return parseAgentResponse(runtime, data, SkillDataError).skills;
}
