import { describe, expect, it, vi } from 'vitest';
import { createThemeManager } from './theme';

function createMemoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

function createFakeMediaQuery(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const query = {
    get matches() {
      return matches;
    },
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    },
  } as unknown as MediaQueryList;
  return {
    query,
    trigger(next: boolean) {
      matches = next;
      for (const listener of listeners) {
        listener({ matches: next } as MediaQueryListEvent);
      }
    },
  };
}

describe('theme manager', () => {
  it('syncs theme mode, accent token attribute, and persistence', () => {
    const storage = createMemoryStorage();
    const target = document.createElement('html');
    const media = createFakeMediaQuery(false);
    const manager = createThemeManager({
      storage,
      target,
      matchMedia: () => media.query,
    });
    const dispose = manager.init();

    expect(target.dataset.theme).toBe('light');
    expect(target.dataset.accent).toBeUndefined();

    manager.setAccent('violet');
    expect(target.dataset.accent).toBe('violet');
    expect(manager.getSnapshot().accent).toBe('violet');

    manager.setMode('dark');
    expect(target.dataset.theme).toBe('dark');

    const listener = vi.fn();
    manager.subscribe(listener);
    manager.cycleAccent();
    expect(manager.getSnapshot().accent).toBe('emerald');
    expect(listener).toHaveBeenCalledTimes(1);

    const restored = createThemeManager({
      storage,
      target,
      matchMedia: () => media.query,
    });
    expect(restored.getSnapshot()).toEqual({
      mode: 'dark',
      resolvedTheme: 'dark',
      accent: 'emerald',
    });

    dispose();
  });

  it('tracks system preference changes in system mode', () => {
    const target = document.createElement('html');
    const media = createFakeMediaQuery(false);
    const manager = createThemeManager({
      storage: null,
      target,
      matchMedia: () => media.query,
    });
    const dispose = manager.init();

    expect(manager.getSnapshot().resolvedTheme).toBe('light');
    media.trigger(true);
    expect(manager.getSnapshot().resolvedTheme).toBe('dark');
    expect(target.dataset.theme).toBe('dark');

    manager.setMode('light');
    media.trigger(false);
    media.trigger(true);
    expect(manager.getSnapshot().resolvedTheme).toBe('light');

    dispose();
  });
});
