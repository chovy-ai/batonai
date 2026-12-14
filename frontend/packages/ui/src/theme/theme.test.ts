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
  it('syncs theme mode, DOM attribute, and persistence', () => {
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

    const listener = vi.fn();
    manager.subscribe(listener);

    manager.setMode('dark');
    expect(target.dataset.theme).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(1);

    manager.toggleMode();
    expect(target.dataset.theme).toBe('light');
    expect(listener).toHaveBeenCalledTimes(2);

    manager.setMode('dark');
    const restored = createThemeManager({
      storage,
      target,
      matchMedia: () => media.query,
    });
    expect(restored.getSnapshot()).toEqual({
      mode: 'dark',
      resolvedTheme: 'dark',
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

  it('suppresses CSS transitions during runtime theme switches', () => {
    const target = document.createElement('html');
    const media = createFakeMediaQuery(false);
    const frames: FrameRequestCallback[] = [];
    const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb);
      return frames.length;
    });
    const cafSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});

    try {
      const manager = createThemeManager({
        storage: null,
        target,
        matchMedia: () => media.query,
      });
      const dispose = manager.init();
      expect(target.classList.contains('no-transitions')).toBe(false);

      manager.setMode('dark');
      expect(target.dataset.theme).toBe('dark');
      expect(target.classList.contains('no-transitions')).toBe(true);
      expect(frames).toHaveLength(1);

      frames[0]?.(16);
      expect(target.classList.contains('no-transitions')).toBe(false);

      dispose();
    } finally {
      rafSpy.mockRestore();
      cafSpy.mockRestore();
    }
  });
});
