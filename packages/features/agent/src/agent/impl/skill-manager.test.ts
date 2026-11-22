import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import { agent, createHarness, instant, skill } from '../../test-support/agent-fixture.test';

it('edits, adds and removes skill files, protects SKILL.md, discards and replaces the whole file set on save', async () => {
  const h = createHarness();
  const { feature } = h;
  try {
    await expect(feature.createSkill('Invalid!', '')).rejects.toHaveProperty(
      'code',
      StatusCode.invalidSkillName,
    );
    expect(h.skillData.createSkill).not.toHaveBeenCalled();
    h.holds.add(feature.openSkill(skill.skillId));
    await vi.waitFor(() => expect(feature.skill(skill.skillId)?.status).toBe('ready'));
    const model = feature.skill(skill.skillId);
    feature.addSkillFile(skill.skillId, '../escape');
    expect(model?.error?.code).toBe(StatusCode.invalidSkillPath);
    feature.addSkillFile(skill.skillId, 'references/Checklist.md');
    expect(model?.error?.code).toBe(StatusCode.invalidSkillPath);
    feature.selectSkillFile(skill.skillId, 'SKILL.md');
    expect(model?.selectedFile).toBe('SKILL.md');
    feature.addSkillFile(skill.skillId, 'references/new.md');
    expect(model?.selectedFile).toBe('references/new.md');
    feature.editSkillFile(skill.skillId, 'references/new.md', 'New notes');
    feature.editSkillFile(skill.skillId, 'SKILL.md', 'Rewritten');
    feature.removeSkillFile(skill.skillId, 'SKILL.md');
    feature.removeSkillFile(skill.skillId, 'references/checklist.md');
    expect(model?.dirtyCount).toBe(3);
    expect([...(model?.added ?? [])]).toEqual(['references/new.md']);
    expect([...(model?.removed ?? [])]).toEqual(['references/checklist.md']);
    feature.discardSkill(skill.skillId);
    expect(model?.dirtyCount).toBe(0);
    expect(model?.selectedFile).toBe('SKILL.md');

    feature.editSkillFile(skill.skillId, 'SKILL.md', 'Saved');
    feature.removeSkillFile(skill.skillId, 'references/checklist.md');
    h.skillData.updateSkill.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.invalidSkillPath, 'failed'),
    );
    await expect(feature.saveSkill(skill.skillId)).rejects.toHaveProperty(
      'code',
      StatusCode.invalidSkillPath,
    );
    expect(model?.dirtyCount).toBe(2);
    await feature.saveSkill(skill.skillId);
    expect(h.skillData.updateSkill).toHaveBeenLastCalledWith(skill.skillId, {
      content: 'Saved',
      files: [],
    });
    expect(model?.dirtyCount).toBe(0);
    expect(feature.skills.skills.get(skill.skillId)?.skill.content).toBe('Saved');
  } finally {
    h.dispose();
  }
});

it('refreshes skill usage after assignment, preserves other assignments, and reports partial failures excluding archived agents', async () => {
  const one = {
    ...agent,
    agentId: 'one',
    name: 'One',
    skills: [{ skillId: 'existing', enabled: false }],
  };
  const two = { ...agent, agentId: 'two', name: 'Two', skills: [] };
  const archived = { ...agent, agentId: 'archived', archivedAt: instant, skills: [] };
  const h = createHarness(undefined, [one, two, archived]);
  const { feature } = h;
  const notice = vi.fn();
  h.holds.add(feature.onError(notice));
  try {
    await feature.refreshList('agents');
    await feature.setSkills(two.agentId, [skill.skillId]);
    expect(feature.skills.skills.get(skill.skillId)?.agents).toEqual([
      { agentId: 'two', name: 'Two' },
    ]);
    await feature.setSkillEnabled(two.agentId, skill.skillId, false);
    expect(h.skillData.listSkills).toHaveBeenCalledTimes(2);
    await feature.setSkills(two.agentId, []);
    h.skillData.setAgentSkills.mockImplementationOnce(async (id, ids) => {
      const updated = {
        ...one,
        skills: ids.map((skillId) => ({ skillId, enabled: skillId !== 'existing' })),
      };
      h.rows.set(id, updated);
      return updated;
    });
    h.skillData.setAgentSkills.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.skillNotFound, 'missing', 'trace-two'),
    );

    const result = await feature.addSkillToAgents(skill.skillId, ['one', 'two', 'archived', 'one']);
    expect(result).toMatchObject({
      succeeded: ['one'],
      failed: [
        {
          agentId: 'two',
          name: 'Two',
          error: { code: StatusCode.skillNotFound, traceId: 'trace-two' },
        },
      ],
    });
    expect(h.skillData.setAgentSkills).toHaveBeenCalledWith('one', ['existing', skill.skillId]);
    expect(h.skillData.setAgentSkills).not.toHaveBeenCalledWith('archived', expect.anything());
    expect(feature.agent('one')?.skills[0]).toEqual({ skillId: 'existing', enabled: false });
    expect(feature.skills.skills.get(skill.skillId)?.agents).toEqual([
      { agentId: 'one', name: 'One' },
    ]);
    expect(notice).toHaveBeenLastCalledWith({
      skillId: skill.skillId,
      error: {
        message: '已添加到 1 个智能体。添加失败：Two',
      },
    });
  } finally {
    h.dispose();
  }
});

it('reports an agent archived after selection as a named assignment failure', async () => {
  const active = { ...agent, skills: [] };
  const h = createHarness(undefined, [active]);
  try {
    await h.feature.refreshList('agents');
    h.rows.set(agent.agentId, { ...active, archivedAt: instant });
    const result = await h.feature.addSkillToAgents(skill.skillId, [agent.agentId]);
    expect(result).toMatchObject({
      succeeded: [],
      failed: [
        { agentId: agent.agentId, name: agent.name, error: { code: StatusCode.agentArchived } },
      ],
    });
  } finally {
    h.dispose();
  }
});
