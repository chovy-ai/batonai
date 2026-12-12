import { configure } from 'mobx';
import { afterEach, beforeEach, expect, vi } from 'vitest';

configure({ enforceActions: 'always' });

// biome-ignore lint/suspicious/noConsole: Preserve the original warning sink before Vitest spies on it.
const warn = console.warn;
const mobxWarnings: string[] = [];
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (typeof args[0] === 'string' && args[0].startsWith('[MobX]')) {
      mobxWarnings.push(args[0]);
      return;
    }
    warn(...args);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  expect(mobxWarnings.splice(0), 'MobX strict-mode warnings').toEqual([]);
});
