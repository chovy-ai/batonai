import { getService } from '@batonai/bedrock/di';
import { DaemonRequestError, ILifecycleService, StatusCode } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import { agentJobs } from '../../register';
import { agent, createHarness, instant, skill } from '../../test-support/agent-fixture.test';

it('boots provider metadata and hostname headlessly, and loads models and runtime skills on demand', async () => {
  const h = createHarness();
  try {
    expect(h.data.listAgents).not.toHaveBeenCalled();
    expect(h.skillData.listSkills).not.toHaveBeenCalled();
    expect(h.providers.listProviders).not.toHaveBeenCalled();
    const lifecycle = getService(h.container, ILifecycleService);
    lifecycle.registerJobs(agentJobs);
    await lifecycle.boot();
    await vi.waitFor(() => expect(h.feature.providers.hostname).toBe('baton-dev'));
    expect(h.feature.providers.providers[0]?.command).toBe('codex app-server');
    expect(h.feature.providers.providerLoad.status).toBe('ready');
    expect(h.providers.listModels).not.toHaveBeenCalled();
    await h.feature.loadProviderModels('codex');
    await h.feature.loadProviderModels('codex');
    expect(h.providers.listModels).toHaveBeenCalledTimes(1);
    expect(h.feature.providers.modelLoads.get('codex')?.status).toBe('ready');

    const runtime = h.feature.runtimeSkills('codex');
    expect(runtime.status).toBe('idle');
    await h.feature.refreshRuntimeSkills('codex');
    expect(runtime.skills[0]?.name).toBe('runtime-1');
    await h.feature.refreshRuntimeSkills('codex');
    expect(h.skillData.listRuntimeSkills).toHaveBeenCalledTimes(2);
    expect(h.data.listAgents).not.toHaveBeenCalled();
    expect(h.skillData.listSkills).not.toHaveBeenCalled();
  } finally {
    h.dispose();
  }
});

it('loads lists once, filters and sorts both lists, restores display settings and clears search on leave', async () => {
  const beta = {
    ...agent,
    agentId: 'beta',
    name: 'Beta',
    description: 'Other',
    provider: 'claude' as const,
    createdAt: '2026-11-22T12:00:00Z',
  };
  const archived = { ...agent, agentId: 'archived', name: 'Archived', archivedAt: instant };
  const h = createHarness(undefined, [beta, archived, agent]);
  const { feature } = h;
  try {
    await feature.loadProviderCatalog();
    const recent = {
      ...skill,
      skillId: 'recent',
      name: 'audit',
      updatedAt: '2026-11-22T13:00:00Z',
    };
    h.skillData.listSkills.mockResolvedValueOnce([
      { skill, agents: [{ agentId: agent.agentId, name: agent.name }] },
      { skill: recent, agents: [] },
    ]);
    const hold = h.holds.add(feature.openList('agents'));
    h.holds.add(feature.openList('skills'));
    await vi.waitFor(() => expect(feature.agents.status).toBe('ready'));
    await vi.waitFor(() => expect(feature.skills.status).toBe('ready'));
    expect(feature.agents.ids).toEqual(['beta', agent.agentId]);
    expect(feature.skills.ids).toEqual(['recent', skill.skillId]);
    expect(feature.agents.activeIds).toHaveLength(2);
    expect(feature.agents.archivedCount).toBe(1);
    expect(feature.agents.statuses.get('beta')).toBe('provider_not_installed');
    feature.setAgentScope('archived');
    expect(feature.agents.ids).toEqual([archived.agentId]);
    feature.setAgentScope('active');
    const display = {
      ...feature.agents.display,
      sort: { field: 'name', direction: 'asc' } as const,
      columns: ['created_at'] as const,
    };
    feature.setListDisplay('agents', display);
    expect(feature.agents.ids).toEqual([agent.agentId, 'beta']);
    feature.setListDisplay('agents', {
      ...display,
      filters: { providers: ['codex'], statuses: ['available'] },
    });
    feature.setListQuery('agents', 'other');
    expect(feature.agents.ids).toEqual([]);
    h.holds.delete(hold);
    expect(feature.agents.query).toBe('');
    expect(feature.agents.ids).toEqual([agent.agentId]);
    h.holds.add(feature.openList('agents'));
    expect(h.data.listAgents).toHaveBeenCalledTimes(2);

    const skillsDisplay = {
      ...feature.skills.display,
      sort: { field: 'name', direction: 'desc' } as const,
      filters: { agentIds: [] },
    };
    feature.setListDisplay('skills', skillsDisplay);
    expect(feature.skills.ids).toEqual([skill.skillId, 'recent']);
    feature.setListQuery('skills', 'audit');
    expect(feature.skills.ids).toEqual(['recent']);
    feature.setListDisplay('skills', { ...skillsDisplay, filters: { agentIds: [agent.agentId] } });
    expect(feature.skills.ids).toEqual([]);

    const restored = createHarness(h.storage);
    try {
      feature.setAgentScope('archived');
      restored.holds.add(restored.feature.openList('agents'));
      restored.holds.add(restored.feature.openList('skills'));
      expect(restored.feature.agents.display).toEqual(feature.agents.display);
      expect(restored.feature.agents.scope).toBe('archived');
      expect(restored.feature.skills.display).toEqual(feature.skills.display);
      expect(restored.feature.agents.query).toBe('');
    } finally {
      restored.dispose();
    }
  } finally {
    h.dispose();
  }
});

it('reports the generated agent status codes and carries diagnostic traces', async () => {
  const h = createHarness();
  const notice = vi.fn();
  h.holds.add(h.feature.onError(notice));
  try {
    const codes = Object.values(StatusCode).filter(
      (code) => Math.trunc(code / 1000) === 206 || code === StatusCode.agentSessionBusy,
    );
    expect(codes).toHaveLength(25);
    for (const code of codes) {
      h.data.archiveAgent.mockRejectedValueOnce(new DaemonRequestError(code, 'transport', 'trace'));
      await expect(h.feature.archive(agent.agentId)).rejects.toHaveProperty('code', code);
      const error = notice.mock.lastCall?.[0]?.error;
      expect(error).toMatchObject({ code, traceId: 'trace' });
      expect(error?.message).not.toContain('操作失败');
    }
    h.data.archiveAgent.mockRejectedValueOnce(new DaemonRequestError(123, 'transport', 'unknown'));
    await expect(h.feature.archive(agent.agentId)).rejects.toHaveProperty('code', 123);
    expect(notice).toHaveBeenLastCalledWith({
      agentId: agent.agentId,
      error: {
        code: 123,
        traceId: 'unknown',
        message: '操作失败（unknown）',
      },
    });
  } finally {
    h.dispose();
  }
});

it('merges skill additions in order and validates environment and MCP editor input', async () => {
  const h = createHarness();
  const { feature } = h;
  try {
    h.holds.add(feature.openAgent(agent.agentId));
    await vi.waitFor(() => expect(feature.edit(agent.agentId)?.status).toBe('ready'));
    expect(
      feature.stageCustomEnv(agent.agentId, [
        { key: 'VALID', value: '' },
        { key: 'VALID', value: 'duplicate' },
      ]),
    ).toBeTruthy();
    expect(feature.edit(agent.agentId)?.customEnv.dirty).toBe(false);
    expect(feature.stageCustomEnv(agent.agentId, [{ key: 'VALID', value: '' }])).toBeUndefined();
    expect(feature.edit(agent.agentId)?.customEnv.value).toEqual({ VALID: '' });

    expect(feature.parseMcpServer('{"url":"https://example.com","command":"npx"}')).toHaveProperty(
      'error',
    );
    expect(feature.parseMcpServer('{"command":"npx","args":["-y"]}')).toEqual({
      server: { command: 'npx', args: ['-y'], env: {}, url: '' },
    });

    await Promise.all([
      feature.addSkills(agent.agentId, ['added-1']),
      feature.addSkills(agent.agentId, ['added-2', 'added-1']),
    ]);
    expect(feature.agent(agent.agentId)?.skills.map(({ skillId }) => skillId)).toEqual([
      ...agent.skills.map(({ skillId }) => skillId),
      'added-1',
      'added-2',
    ]);
  } finally {
    h.dispose();
  }
});

it('refreshes inherited MCP by provider and preserves a retryable catalog error', async () => {
  const h = createHarness();
  try {
    const server = {
      name: 'github',
      command: 'node',
      args: ['github.js'],
      url: '',
      path: '/fixture/.claude.json',
    };
    h.providers.listMcpServers.mockResolvedValueOnce([server]);
    const model = h.feature.runtimeMcp('claude');
    expect(model.status).toBe('idle');
    await h.feature.refreshRuntimeMcp('claude');
    expect(model.servers).toEqual([server]);
    h.providers.listMcpServers.mockRejectedValueOnce(
      new DaemonRequestError(123, 'Cannot read provider config', 'mcp-config-trace'),
    );
    await h.feature.refreshRuntimeMcp('claude');
    expect(model.status).toBe('error');
    expect(model.error).toMatchObject({ code: 123, traceId: 'mcp-config-trace' });
    expect(model.error?.message).toContain('mcp-config-trace');
    h.providers.listMcpServers.mockResolvedValueOnce([]);
    await h.feature.refreshRuntimeMcp('claude');
    expect(model.status).toBe('ready');
    expect(model.servers).toEqual([]);
    expect(model.error).toBeUndefined();
  } finally {
    h.dispose();
  }
});
