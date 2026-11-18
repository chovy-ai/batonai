import { expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ ipcMain: {} }));

import { isTrustedFrame } from './trusted-frame';

it('validates scheme and authority rather than URL string prefixes', () => {
  expect(isTrustedFrame('app://batonai/index.html', 'app://batonai')).toBe(true);
  expect(isTrustedFrame('app://batonai.attacker/index.html', 'app://batonai')).toBe(false);
  expect(isTrustedFrame('http://127.0.0.1:5173/path', 'http://127.0.0.1:5173')).toBe(true);
  expect(isTrustedFrame('http://127.0.0.1:5174/', 'http://127.0.0.1:5173')).toBe(false);
  expect(isTrustedFrame('http://batonai/', 'app://batonai')).toBe(false);
  expect(isTrustedFrame('app://user@batonai/', 'app://batonai')).toBe(false);
  expect(isTrustedFrame('invalid', 'app://batonai')).toBe(false);
});
