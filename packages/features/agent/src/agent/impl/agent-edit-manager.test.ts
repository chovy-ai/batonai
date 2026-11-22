import type { Agent } from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import { agent, createHarness } from '../../test-support/agent-fixture.test';

it('debounces text and serializes select saves with the latest text for each agent', async () => {
  vi.useFakeTimers();
  const h = createHarness();
  const { feature } = h;
  const savedEvent = vi.fn();
  h.holds.add(feature.onDidAutosave(savedEvent));
  try {
    await feature.refreshList('agents');
    h.holds.add(feature.openAgent(agent.agentId));
    let settle: (value: Agent) => void = () => {};
    h.data.updateAgent.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settle = resolve;
        }),
    );

    feature.update(agent.agentId, { name: 'First' });
    await vi.advanceTimersByTimeAsync(200);
    feature.update(agent.agentId, { name: 'Second' });
    feature.update(agent.agentId, { model: 'new-model' });
    await vi.advanceTimersByTimeAsync(499);
    expect(h.data.updateAgent.mock.calls).toEqual([[agent.agentId, { model: 'new-model' }]]);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.data.updateAgent).toHaveBeenCalledTimes(1);
    feature.update(agent.agentId, { name: 'Last' });
    await vi.advanceTimersByTimeAsync(500);
    const saved = { ...agent, model: 'new-model' };
    h.rows.set(agent.agentId, saved);
    settle(saved);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.data.updateAgent.mock.calls).toEqual([
      [agent.agentId, { model: 'new-model' }],
      [agent.agentId, { name: 'Last' }],
    ]);
    expect(feature.agent(agent.agentId)).toMatchObject({ name: 'Last', model: 'new-model' });
    expect(savedEvent.mock.calls).toEqual([[agent.agentId], [agent.agentId]]);
    expect(feature.edit(agent.agentId)?.autosave).toMatchObject({
      input: {},
      pending: false,
      saving: false,
    });
  } finally {
    h.dispose();
    vi.useRealTimers();
  }
});

it('keeps failed autosave input, reports validation hints and retries the latest fields', async () => {
  vi.useFakeTimers();
  const h = createHarness();
  const { feature } = h;
  const notice = vi.fn();
  h.holds.add(feature.onError(notice));
  try {
    await feature.refreshList('agents');
    h.holds.add(feature.openAgent(agent.agentId));
    feature.update(agent.agentId, { conversationStarters: [{ label: '', prompt: 'Run' }] });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.data.updateAgent).not.toHaveBeenCalled();
    expect(feature.edit(agent.agentId)?.autosave.errors.conversationStarters).toBeDefined();
    feature.update(agent.agentId, { conversationStarters: [] });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.data.updateAgent).toHaveBeenCalledWith(agent.agentId, { conversationStarters: [] });

    h.data.updateAgent.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.agentNameUsed, 'duplicate', 'trace'),
    );
    feature.update(agent.agentId, { name: 'Draft name' });
    await vi.advanceTimersByTimeAsync(500);
    expect(feature.agent(agent.agentId)?.name).toBe(agent.name);
    expect(feature.edit(agent.agentId)?.autosave).toMatchObject({
      input: { name: 'Draft name' },
      error: { traceId: 'trace', code: StatusCode.agentNameUsed },
    });
    expect(notice).toHaveBeenCalledOnce();
    feature.retryUpdate(agent.agentId);
    await vi.advanceTimersByTimeAsync(0);
    expect(feature.agent(agent.agentId)?.name).toBe('Draft name');
    expect(feature.edit(agent.agentId)?.autosave.input).toEqual({});
  } finally {
    h.dispose();
    vi.useRealTimers();
  }
});

it('persists explicit drafts, keeps failed and concurrently edited input, and protects archived agents', async () => {
  const h = createHarness();
  const { feature } = h;
  const id = agent.agentId;
  try {
    h.holds.add(feature.openAgent(id));
    await vi.waitFor(() => expect(feature.edit(id)?.status).toBe('ready'));
    feature.setEditDraft(id, 'instructions', agent.instructions);
    expect(feature.edit(id)?.instructions.dirty).toBe(false);
    feature.setEditDraft(id, 'instructions', 'Edited instructions');
    expect(feature.edit(id)?.instructions.dirty).toBe(true);
    await feature.saveInstructions(id);
    expect(feature.agent(id)?.instructions).toBe('Edited instructions');
    expect(feature.edit(id)?.instructions.dirty).toBe(false);

    h.data.updateAgent.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.invalidAgentLaunch, 'reserved'),
    );
    feature.setEditDraft(id, 'customEnv', { RESERVED: 'test' });
    await expect(feature.saveCustomEnv(id)).rejects.toHaveProperty(
      'code',
      StatusCode.invalidAgentLaunch,
    );
    expect(feature.edit(id)?.customEnv).toMatchObject({
      dirty: true,
      value: { RESERVED: 'test' },
      error: { message: '包含 BatonAI 保留的参数或环境变量' },
    });
    feature.discardEditDraft(id, 'customEnv');
    expect(feature.edit(id)?.customEnv.dirty).toBe(false);

    let complete: (row: Agent) => void = () => {};
    h.data.updateAgent.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    feature.setEditDraft(id, 'customArgs', ['first']);
    const saved = feature.saveCustomArgs(id);
    await vi.waitFor(() =>
      expect(h.data.updateAgent).toHaveBeenLastCalledWith(id, { customArgs: ['first'] }),
    );
    feature.setEditDraft(id, 'customArgs', ['second']);
    complete({ ...agent, customArgs: ['first'] });
    await saved;
    expect(feature.edit(id)?.customArgs).toMatchObject({ value: ['second'], dirty: true });
    await feature.saveCustomArgs(id);

    feature.setEditDraft(id, 'mcpServer', {
      originalName: 'review',
      name: 'renamed',
      server: {
        command: 'tools',
        args: [],
        env: {},
        url: '',
      },
    });
    await feature.saveMcpServer(id);
    expect(Object.keys(feature.agent(id)?.mcpConfig?.mcpServers ?? {})).toEqual(['renamed']);

    feature.setEditDraft(id, 'instructions', 'Keep draft');
    await feature.archive(id);
    feature.setEditDraft(id, 'instructions', 'Reject this');
    feature.update(id, { name: 'Rejected' });
    const code = StatusCode.agentArchived;
    const before = h.data.updateAgent.mock.calls.length;
    await expect(feature.saveInstructions(id)).rejects.toHaveProperty('code', code);
    await expect(feature.removeMcpServer(id, 'renamed')).rejects.toHaveProperty('code', code);
    await expect(feature.setSkills(id, [])).rejects.toHaveProperty('code', code);
    await expect(feature.setSkillEnabled(id, 'skill-1', true)).rejects.toHaveProperty('code', code);
    await expect(feature.setRuntimeSkillEnabled(id, 'runtime-1', true)).rejects.toHaveProperty(
      'code',
      code,
    );
    await expect(feature.setAvatar(id, { emoji: '🐼' })).rejects.toHaveProperty('code', code);
    await expect(feature.deleteMemory(id, 'feedback/test.md')).rejects.toHaveProperty('code', code);
    expect(h.data.updateAgent).toHaveBeenCalledTimes(before);
    expect(h.skillData.setAgentSkills).not.toHaveBeenCalled();
    expect(h.memoryData.deleteMemory).not.toHaveBeenCalled();
    expect(feature.edit(id)?.instructions.value).toBe('Keep draft');
    await feature.restore(id);
    expect(feature.agent(id)?.archivedAt).toBeUndefined();
  } finally {
    h.dispose();
  }
});

it('uploads avatar bytes through file-data before writing the file reference', async () => {
  const h = createHarness();
  const { feature } = h;
  try {
    const file = new File(['bytes'], 'avatar.png', { type: 'image/png' });
    await feature.setAvatar(agent.agentId, { file });
    expect(h.files.upload).toHaveBeenCalledWith(file, {
      name: 'avatar.png',
      mimeType: 'image/png',
    });
    expect(h.data.updateAgent).toHaveBeenCalledWith(agent.agentId, { avatar: 'uploaded' });
    expect(feature.avatarUrl('uploaded')).toBe('app://file/uploaded');
    expect(feature.avatarUrl('emoji:🐼')).toBeUndefined();
    const key = feature.createDraft();
    await feature.setDraftAvatar(key, { file });
    expect(feature.draft(key)?.draft.input.avatar).toBe('uploaded');
  } finally {
    h.dispose();
  }
});
