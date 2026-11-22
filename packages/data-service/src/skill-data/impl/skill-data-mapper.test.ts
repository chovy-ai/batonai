import { readFileSync } from 'node:fs';
import { ListSkillsResponseSchema } from '@batonai/proto/daemon/v1/skill';
import { fromJsonString } from '@bufbuild/protobuf';
import { expect, it } from 'vitest';
import { SkillDataError } from '../skill-data.interface';
import {
  mapRuntimeSkills,
  mapSkillAssignment,
  mapSkillData,
  mapSkillsData,
} from './skill-data-mapper';

it('parses listed skills, their files and agent references', () => {
  const json = readFileSync(
    new URL('../../../../../samples/agent/list-skills-response.json', import.meta.url),
    'utf8',
  );
  const { data } = fromJsonString(ListSkillsResponseSchema, json);
  const list = mapSkillsData(data);
  expect(list).toMatchObject([
    {
      skill: {
        skillId: 'skill-1',
        files: [{ path: 'references/checklist.md', content: '测试覆盖' }],
        updatedAt: '2026-11-22T12:01:00Z',
      },
      agents: [{ agentId: 'agent-1', name: '代码评审' }],
    },
  ]);
  expect(mapSkillData(data?.skills[0])).toEqual(list[0]?.skill);
  expect(
    mapRuntimeSkills({ skills: [{ name: 'review', description: '', path: '/tmp/review' }] }),
  ).toHaveLength(1);
  expect(() => mapSkillAssignment({})).toThrow(SkillDataError);
});
