import type { IAppStorageService } from '@batonai/infra';
import { describe, expect, it } from 'vitest';
import { RightPanelStore } from './right-panel-store';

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

describe('RightPanelStore', () => {
  it('isolates surfaces, active tab, and width per conversation scope and persists to v2 storage', () => {
    const storage = createMemoryStorage();
    const store = new RightPanelStore(storage);

    store.setScope('c:conv-a');
    store.openSurface({ id: 'files', kind: 'files' });
    store.openSurface({ id: 'file:src/app.ts', kind: 'file', path: 'src/app.ts' });
    store.setWidth(620);

    store.setScope('c:conv-b');
    store.openSurface({ id: 'diff', kind: 'diff' });
    store.setWidth(420);

    expect(store.current.surfaces.map((s) => s.id)).toEqual(['diff']);
    expect(store.current.width).toBe(420);

    store.setScope('c:conv-a');
    expect(store.current.surfaces.map((s) => s.id)).toEqual(['files', 'file:src/app.ts']);
    expect(store.current.activeSurfaceId).toBe('file:src/app.ts');
    expect(store.current.width).toBe(620);

    const restored = new RightPanelStore(storage);
    restored.restore();
    restored.setScope('c:conv-a');
    expect(restored.current.surfaces.map((s) => s.id)).toEqual(['files', 'file:src/app.ts']);
    expect(restored.current.width).toBe(620);
  });

  it('activates adjacent tabs on close, enters empty state on last close, reorders, and reopens closed tabs', () => {
    const store = new RightPanelStore(createMemoryStorage());
    store.setScope('c:1');
    store.openSurface({ id: 'subtasks', kind: 'subtasks' });
    store.openSurface({ id: 'files', kind: 'files' });
    store.openSurface({ id: 'diff', kind: 'diff' });

    store.moveSurfaces(['diff'], 'subtasks', 'left');
    expect(store.current.surfaces.map((s) => s.id)).toEqual(['diff', 'subtasks', 'files']);

    store.activateSurface('subtasks');
    store.closeSurface('subtasks');
    expect(store.current.activeSurfaceId).toBe('files');

    store.closeAllSurfaces();
    expect(store.current.surfaces).toHaveLength(0);
    expect(store.current.activeSurfaceId).toBeNull();
    expect(store.current.isOpen).toBe(true);

    store.reopenLastClosed();
    expect(store.current.surfaces).toHaveLength(1);
    expect(store.current.activeSurfaceId).toBe('files');
  });
});
