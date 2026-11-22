import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import { agent, createHarness } from '../../test-support/agent-fixture.test';

it('runs all three steps, restores drafts, and keeps input after storage or creation fails', async () => {
  const h = createHarness();
  const { feature } = h;
  const notice = vi.fn();
  h.holds.add(feature.onError(notice));
  try {
    await feature.loadProviderCatalog();
    const key = feature.createDraft();
    expect(feature.draft(key)).toMatchObject({ step: 1, dirty: false });
    expect(feature.draft(key)?.draft.input.avatar).toMatch(/^emoji:/);
    expect(feature.advanceDraft(key)).toBe(false);
    expect(feature.draft(key)?.errors.provider).toBe('请选择 Provider');
    feature.updateDraft(key, { provider: 'claude' });
    expect(feature.advanceDraft(key)).toBe(false);
    feature.updateDraft(key, { provider: 'codex' });
    expect(feature.advanceDraft(key)).toBe(true);

    await expect(feature.submitDraft(key)).rejects.toThrow('请检查智能体配置');
    expect(feature.draft(key)?.errors.name).toBeDefined();
    feature.updateDraft(key, { input: { name: 'New agent', description: '🐱'.repeat(256) } });
    await expect(feature.submitDraft(key)).rejects.toThrow('请检查智能体配置');
    expect(feature.draft(key)?.errors.description).toBe('描述不能超过 255 字');
    feature.updateDraft(key, { input: { description: 'New work' } });
    h.drafts.writeDraft.mockImplementationOnce(() => {
      throw new Error('disk failure');
    });
    feature.updateDraft(key, { input: { instructions: 'Keep typing' } });
    expect(feature.draft(key)?.draft.input.instructions).toBe('Keep typing');
    expect(notice).toHaveBeenLastCalledWith({ draftKey: key, error: { message: '操作失败' } });
    feature.updateDraft(key, { skillIds: ['skill-1'] });
    const restored = createHarness(h.storage);
    try {
      expect(restored.feature.restoreDraft(key)).toMatchObject({
        step: 2,
        dirty: true,
        draft: { input: { name: 'New agent', instructions: 'Keep typing' }, skillIds: ['skill-1'] },
      });
    } finally {
      restored.dispose();
    }

    h.data.createAgent.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.agentNameUsed, 'duplicate', 'trace'),
    );
    await expect(feature.submitDraft(key)).rejects.toHaveProperty('code', StatusCode.agentNameUsed);
    expect(feature.draft(key)?.draft.input.name).toBe('New agent');
    expect(h.storage.drafts.has(key)).toBe(true);
    h.skillData.setAgentSkills.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.skillNotFound, 'missing', 'trace'),
    );
    const [id, sameId] = await Promise.all([feature.submitDraft(key), feature.submitDraft(key)]);
    expect(id).toBe(sameId);
    expect(feature.draft(key)).toMatchObject({
      step: 3,
      dirty: false,
      createdAgentId: id,
      skillError: { code: StatusCode.skillNotFound },
    });
    expect(h.data.createAgent).toHaveBeenCalledTimes(2);
    expect(h.storage.drafts.has(key)).toBe(false);
    feature.discardDraft(key);
    expect(feature.restoreDraft(key)).toMatchObject({ step: 1, dirty: false });
  } finally {
    h.dispose();
  }
});

it('duplicates all writable settings and applies copied assignments, paused skills and runtime exclusions in order', async () => {
  const h = createHarness();
  const { feature } = h;
  try {
    await feature.refreshList('agents');
    const key = feature.createDraft({ agentId: agent.agentId });
    expect(feature.draft(key)).toMatchObject({
      step: 2,
      draft: {
        provider: agent.provider,
        disabledSkillIds: ['skill-1'],
        disabledRuntimeSkills: agent.disabledRuntimeSkills,
      },
    });
    const id = await feature.submitDraft(key);
    expect(h.data.createAgent).toHaveBeenCalledWith({
      name: 'Alpha 副本',
      description: agent.description,
      avatar: agent.avatar,
      provider: agent.provider,
      instructions: agent.instructions,
      model: agent.model,
      reasoningEffort: agent.reasoningEffort,
      serviceTier: agent.serviceTier,
      permissionMode: agent.permissionMode,
      customEnv: agent.customEnv,
      customArgs: agent.customArgs,
      mcpConfig: agent.mcpConfig,
      conversationStarters: agent.conversationStarters,
    });
    expect(h.skillData.setAgentSkills).toHaveBeenCalledWith(id, ['skill-1']);
    expect(h.skillData.setAgentSkillEnabled).toHaveBeenCalledWith(id, 'skill-1', false);
    expect(h.skillData.setDisabledRuntimeSkills).toHaveBeenCalledWith(id, ['runtime-1']);
    expect(h.skillData.setAgentSkills).toHaveBeenCalledBefore(h.skillData.setAgentSkillEnabled);
    expect(h.skillData.setAgentSkillEnabled).toHaveBeenCalledBefore(
      h.skillData.setDisabledRuntimeSkills,
    );
    expect(h.skillData.listSkills).toHaveBeenCalledTimes(1);
    expect(feature.agent(id)?.skills).toEqual(agent.skills);
  } finally {
    h.dispose();
  }
});
