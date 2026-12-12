import { describe, expect, it } from 'vitest';
import {
  fileDiffContextNewLines,
  fnv1a32,
  getFileViewedRange,
  hideWhitespaceChanges,
  isLineInFileDiff,
  parseCodeReviewFiles,
} from './diff-patch';

describe('diff-patch', () => {
  it('parses per-file patches, supports unified fallback, and checks line containment', () => {
    const parsed = parseCodeReviewFiles(
      [
        {
          path: 'src/math.ts',
          status: 'modified',
          additions: 2,
          deletions: 1,
          patch:
            '@@ -1,3 +1,4 @@\n export function add(a: number, b: number) {\n-  return a;\n+  // sum\n+  return a + b;\n }',
        },
        {
          path: 'assets/huge.bin',
          status: 'modified',
          additions: 0,
          deletions: 0,
          patch: '',
        },
      ],
      undefined,
      { embedNoPatchFiles: true },
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.hasPatch).toBe(true);
    expect(parsed[1]?.hasPatch).toBe(false);
    expect(parsed[1]?.fileDiff?.hunks).toEqual([]);
    expect(isLineInFileDiff(parsed[0]?.fileDiff, 3, 'RIGHT')).toBe(true);
    expect(isLineInFileDiff(parsed[0]?.fileDiff, 50, 'RIGHT')).toBe(false);
    expect(isLineInFileDiff(parsed[0]?.fileDiff, 2, 'LEFT')).toBe(true);
    const firstDiff = parsed[0]?.fileDiff;
    expect(firstDiff).toBeDefined();
    if (firstDiff) {
      expect(fileDiffContextNewLines(firstDiff).get(1)).toBe(1);
      expect(fileDiffContextNewLines(firstDiff).get(3)).toBe(4);
    }
  });

  it('hides whitespace-only edits while preserving sourceFileDiff', () => {
    const parsed = parseCodeReviewFiles(
      [
        {
          path: 'src/indent.ts',
          status: 'modified',
          additions: 1,
          deletions: 1,
          patch: '@@ -1,3 +1,3 @@\n function f() {\n-  return 1;\n+    return 1;\n }',
        },
      ],
      undefined,
      { ignoreWhitespace: true },
    );
    expect(parsed[0]?.sourceFileDiff?.hunks[0]?.additionLines).toBe(1);
    expect(parsed[0]?.fileDiff?.hunks[0]?.additionLines).toBe(0);
    const sourceDiff = parsed[0]?.sourceFileDiff;
    expect(sourceDiff).toBeDefined();
    if (sourceDiff) {
      expect(hideWhitespaceChanges(sourceDiff).hunks[0]?.deletionLines).toBe(0);
    }
  });

  it('computes Shift+Click viewed ranges and deterministic fnv1a32 hashes', () => {
    const files = [{ path: 'a.ts' }, { path: 'b.ts' }, { path: 'c.ts' }, { path: 'd.ts' }];
    expect(getFileViewedRange(files, 'c.ts', 'a.ts').map((f) => f.path)).toEqual([
      'a.ts',
      'b.ts',
      'c.ts',
    ]);
    expect(getFileViewedRange(files, 'b.ts', null).map((f) => f.path)).toEqual(['b.ts']);
    expect(fnv1a32('abc')).toBe(fnv1a32('abc'));
    expect(fnv1a32('abc')).not.toBe(fnv1a32('abd'));
  });

  it('parses a 1200-line pull request diff quickly', () => {
    const lines = Array.from({ length: 1200 }, (_, i) => `+export const line${i} = ${i};`).join(
      '\n',
    );
    const patch = `@@ -0,0 +1,1200 @@\n${lines}`;
    const start = performance.now();
    const parsed = parseCodeReviewFiles([
      {
        path: 'src/large-generated.ts',
        status: 'added',
        additions: 1200,
        deletions: 0,
        patch,
      },
    ]);
    const elapsed = performance.now() - start;
    expect(parsed[0]?.hasPatch).toBe(true);
    expect(parsed[0]?.fileDiff?.hunks[0]?.additionCount).toBe(1200);
    expect(elapsed).toBeLessThan(2000);
  });
});
