import { describe, expect, it } from 'vitest';
import { classifyChangedFile, isTestChangedFile, summarizeChangedFiles } from './changed-file-kind';

describe('changed-file-kind', () => {
  it('classifies code, tests, mocks, generated, and docs files', () => {
    expect(classifyChangedFile('src/app.ts')).toBe('code');
    expect(classifyChangedFile('src/app.test.ts')).toBe('tests');
    expect(classifyChangedFile('src/__mocks__/client.ts')).toBe('mocks');
    expect(classifyChangedFile('pnpm-lock.yaml')).toBe('generated');
    expect(classifyChangedFile('docs/guide.md')).toBe('docs');
    expect(classifyChangedFile('requirements.txt')).toBe('code');
    expect(isTestChangedFile('src/app.test.ts')).toBe(true);
    expect(isTestChangedFile('src/app.ts')).toBe(false);
  });

  it('summarizes additions and deletions by category', () => {
    const summary = summarizeChangedFiles([
      { path: 'src/a.ts', additions: 10, deletions: 3 },
      { path: 'src/a.test.ts', additions: 20, deletions: 1 },
      { path: 'README.md', additions: 5, deletions: 2 },
    ]);
    expect(summary.code).toEqual({ additions: 10, deletions: 3 });
    expect(summary.tests).toEqual({ additions: 20, deletions: 1 });
    expect(summary.docs).toEqual({ additions: 5, deletions: 2 });
  });
});
