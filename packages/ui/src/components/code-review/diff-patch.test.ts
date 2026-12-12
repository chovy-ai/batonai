import { describe, expect, it } from 'vitest';
import { isLineInFileDiff, parseCodeReviewFiles } from './diff-patch';

describe('diff-patch', () => {
  it('parses per-file GitHub patches and checks line containment', () => {
    const parsed = parseCodeReviewFiles([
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
    ]);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.hasPatch).toBe(true);
    expect(parsed[1]?.hasPatch).toBe(false);
    expect(isLineInFileDiff(parsed[0]?.fileDiff, 3, 'RIGHT')).toBe(true);
    expect(isLineInFileDiff(parsed[0]?.fileDiff, 50, 'RIGHT')).toBe(false);
    expect(isLineInFileDiff(parsed[0]?.fileDiff, 2, 'LEFT')).toBe(true);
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
