import { configure } from 'mobx';
import { afterEach, beforeEach, expect, vi } from 'vitest';

configure({ enforceActions: 'always' });

const warnings: string[] = [];
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation((message: unknown) => {
    if (typeof message === 'string' && message.startsWith('[MobX]')) {
      warnings.push(message);
    }
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  expect(warnings.splice(0), 'MobX strict-mode warnings').toEqual([]);
});
