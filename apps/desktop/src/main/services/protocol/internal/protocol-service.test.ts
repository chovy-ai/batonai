import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ net: {}, protocol: {} }));

import { resolveAsset } from './resolve-asset';

let directory: string;
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'batonai-assets-'));
  mkdirSync(join(directory, 'renderer'));
  writeFileSync(join(directory, 'renderer/index.html'), 'app');
  writeFileSync(join(directory, 'secret'), 'secret');
  symlinkSync(join(directory, 'secret'), join(directory, 'renderer/link'));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));
it('serves files within the renderer directory', () => {
  expect(resolveAsset(join(directory, 'renderer'), 'app://batonai/')).toContain('index.html');
});
it('rejects encoded traversal, foreign origins and escaping symlinks', () => {
  for (const address of [
    'app://batonai/..%2fsecret',
    'app://attacker/index.html',
    'app://batonai/link',
    'app://batonai/%00',
  ]) {
    expect(() => resolveAsset(join(directory, 'renderer'), address)).toThrow();
  }
});
