import type { IAppStorageService } from '@batonai/infra';
import { describe, expect, it } from 'vitest';
import { TaskBoardPresentationDataService } from './task-board-presentation-data-service';

function createMemoryStorage(): IAppStorageService {
  const map = new Map<string, string>();
  return {
    _serviceBrand: undefined,
    read: (key) => map.get(key) ?? null,
    write: (key, value) => {
      map.set(key, value);
    },
    remove: (key) => {
      map.delete(key);
    },
  };
}

describe('TaskBoardPresentationDataService', () => {
  it('returns defaults when empty and round-trips saved preferences', () => {
    const service = new TaskBoardPresentationDataService(createMemoryStorage());
    expect(service.readPreferences()).toEqual({
      openMode: 'peek',
      workPanelOpen: true,
      collapsedStatuses: [],
      lastReadAtByIssue: {},
    });

    const next = {
      openMode: 'full' as const,
      workPanelOpen: false,
      collapsedStatuses: ['done', 'cancelled'],
      lastReadAtByIssue: { 'iss-1': '2026-11-26T10:00:00.000Z' },
    };
    service.savePreferences(next);
    expect(service.readPreferences()).toEqual(next);
  });

  it('falls back to defaults when persisted JSON is corrupt', () => {
    const storage = createMemoryStorage();
    storage.write('task-board-presentation:v1', '{not valid json');
    const service = new TaskBoardPresentationDataService(storage);
    expect(service.readPreferences().openMode).toBe('peek');
    expect(service.readPreferences().workPanelOpen).toBe(true);
  });
});
