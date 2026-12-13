import type { IAgentDataService, IMemoryDataService } from '@batonai/data-service';
import { describe, expect, it, vi } from 'vitest';
import { MemoryService } from './memory-service';

describe('MemoryService', () => {
  it('loads router first, browses entries, searches, edits, deletes, and restores trash', async () => {
    const agentData = {
      listAgents: vi.fn().mockResolvedValue([
        {
          agentId: 'worker-1',
          name: 'Reviewer',
          description: 'Reviews PRs',
          provider: 'codex',
          instructions: '',
          customEnv: {},
          customArgs: [],
          disabledRuntimeSkills: [],
          createdAt: '2026-12-13T00:00:00Z',
          updatedAt: '2026-12-13T00:00:00Z',
          skills: [],
        },
        {
          agentId: 'router',
          name: 'Router',
          description: 'Built-in assistant',
          instructions: '',
          customEnv: {},
          customArgs: [],
          disabledRuntimeSkills: [],
          createdAt: '2026-12-13T00:00:00Z',
          updatedAt: '2026-12-13T00:00:00Z',
          skills: [],
        },
      ]),
    } as unknown as IAgentDataService;

    const entry = {
      path: 'prefs/style.md',
      title: 'Style',
      description: 'Code style',
      body: 'Keep it small.',
      source: 'user',
      updatedAt: '2026-12-13T01:00:00Z',
      document: '---\ntitle: Style\ndescription: Code style\n---\n\nKeep it small.\n',
      size: 64,
    };

    const memoryData = {
      getIndex: vi.fn().mockResolvedValue({ index: '# Memory\n', root: '/tmp/router/memory' }),
      list: vi.fn().mockResolvedValue([entry]),
      read: vi.fn().mockResolvedValue(entry),
      search: vi
        .fn()
        .mockResolvedValue([{ path: 'prefs/style.md', title: 'Style', snippet: 'Keep it small.' }]),
      write: vi.fn().mockResolvedValue(entry),
      writeDocument: vi
        .fn()
        .mockResolvedValue({ ...entry, body: 'Updated.', document: 'Updated.' }),
      delete: vi.fn().mockResolvedValue(undefined),
      listTrash: vi.fn().mockResolvedValue([
        {
          trashPath: '.trash/20261213-style.md',
          originalPath: 'prefs/style.md',
          title: 'Style',
          deletedAt: '2026-12-13T02:00:00Z',
        },
      ]),
      readTrash: vi.fn().mockResolvedValue(entry),
      restore: vi.fn().mockResolvedValue(entry),
      clear: vi.fn().mockResolvedValue(undefined),
    } as unknown as IMemoryDataService;

    const service = new MemoryService(agentData, memoryData);
    await service.load();

    expect(service.model.agents[0]?.agentId).toBe('router');
    expect(service.model.selectedAgentId).toBe('router');
    expect(service.model.selectedPath).toBe('prefs/style.md');
    expect(service.model.selectedEntry?.title).toBe('Style');

    await service.search('small');
    expect(service.model.searchHits).toHaveLength(1);

    const saved = await service.saveDocument('prefs/style.md', 'Updated.');
    expect(saved).toBe(true);
    expect(memoryData.writeDocument).toHaveBeenCalledWith(
      'router',
      'prefs/style.md',
      'Updated.',
      '2026-12-13T01:00:00Z',
    );

    await service.selectTrash('.trash/20261213-style.md');
    expect(service.model.viewMode).toBe('trash');
    expect(await service.restoreTrash('.trash/20261213-style.md')).toBe(true);
    expect(memoryData.restore).toHaveBeenCalledWith('router', '.trash/20261213-style.md');

    service.dispose();
  });
});
