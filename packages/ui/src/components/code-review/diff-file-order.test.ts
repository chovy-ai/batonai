import { describe, expect, it } from 'vitest';
import { sortDiffFiles } from './diff-file-order';

describe('sortDiffFiles', () => {
  it('orders source files ahead of docs, tests, and generated files', () => {
    const ordered = sortDiffFiles([
      { path: 'pnpm-lock.yaml' },
      { path: 'src/app.test.ts' },
      { path: 'README.md' },
      { path: 'src/zebra.ts' },
      { path: 'src/alpha.ts' },
    ]);
    expect(ordered.map((item) => item.path)).toEqual([
      'src/alpha.ts',
      'src/zebra.ts',
      'README.md',
      'src/app.test.ts',
      'pnpm-lock.yaml',
    ]);
  });
});
