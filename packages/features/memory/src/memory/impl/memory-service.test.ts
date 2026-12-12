import type { IMemoryDataService, IProviderDataService } from '@batonai/data-service';
import { describe, expect, it, vi } from 'vitest';
import { MemoryService } from './memory-service';

function createMocks() {
  const memoryData: IMemoryDataService = {
    _serviceBrand: undefined,
    listStores: vi.fn(async () => [
      {
        ownerKind: 'user' as const,
        ownerId: 'local',
        root: '/data/users/local/memory',
        fileCount: 2,
        totalBytes: 256,
        pendingNotes: 1,
        pendingMarks: 0,
        lastDreamingStatus: 'completed',
        lastDreamingError: '',
      },
    ]),
    listFiles: vi.fn(async () => ({
      root: '/data/user/memory',
      files: [
        { path: 'notes/a.md', size: 100 },
        { path: 'MEMORY.md', size: 156 },
      ],
    })),
    readFile: vi.fn(async (_kind, _id, path) => ({
      path,
      content: `# ${path}`,
      size: 156,
      binary: false,
    })),
    getSettings: vi.fn(async () => ({
      dreamingProvider: 'claude',
      dreamingModel: 'claude-opus-4-6',
      dreamingReasoningEffort: 'high',
      dreamingHour: 3,
    })),
    updateSettings: vi.fn(async (settings) => settings),
    listDreamingRuns: vi.fn(async () => ({
      runs: [
        {
          id: 'run-1',
          status: 'completed',
          notesProcessed: 1,
          marksProcessed: 0,
          sessionsExported: 1,
          provider: 'claude',
          model: 'claude-opus-4-6',
          error: '',
        },
      ],
    })),
    runDreaming: vi.fn(async () => 1),
  };

  const providerData: IProviderDataService = {
    _serviceBrand: undefined,
    listProviders: vi.fn(async () => [
      { provider: 'claude' as const, available: true, version: '1.0.0', command: 'claude' },
    ]),
    listModels: vi.fn(async () => [
      {
        id: 'claude-opus-4-6',
        name: 'Claude Opus 4.6',
        description: '',
        isDefault: true,
        reasoningEfforts: [{ id: 'high', description: 'High' }],
        defaultReasoningEffort: 'high',
        serviceTiers: [],
      },
    ]),
    listMcpServers: vi.fn(async () => []),
  };

  return { memoryData, providerData };
}

describe('MemoryService', () => {
  it('loads stores, settings, files and prefers MEMORY.md on initial selection', async () => {
    const { memoryData, providerData } = createMocks();
    const service = new MemoryService(memoryData, providerData);
    try {
      await service.load();
      expect(service.model.stores).toHaveLength(1);
      expect(service.model.selectedStore?.ownerId).toBe('local');
      expect(service.model.selectedFilePath).toBe('MEMORY.md');
      expect(service.model.fileContent?.content).toBe('# MEMORY.md');
      expect(service.model.dreamingHistory?.runs).toHaveLength(1);
      expect(service.model.settings.dreamingHour).toBe(3);
    } finally {
      service.dispose();
    }
  });

  it('persists dreaming settings and triggers manual dreaming', async () => {
    const { memoryData, providerData } = createMocks();
    const service = new MemoryService(memoryData, providerData);
    try {
      await service.load();
      const saved = await service.saveSettings({
        dreamingProvider: 'codex',
        dreamingModel: 'gpt-5.4',
        dreamingReasoningEffort: 'medium',
        dreamingHour: 4,
      });
      expect(saved).toBe(true);
      expect(service.model.settings.dreamingHour).toBe(4);

      const queued = await service.runDreaming();
      expect(queued).toBe(1);
      expect(memoryData.runDreaming).toHaveBeenCalledWith({
        ownerKind: 'user' as const,
        ownerId: 'local',
      });
    } finally {
      service.dispose();
    }
  });
});
