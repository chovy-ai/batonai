import { describe, expect, it } from 'vitest';
import { diffFileTreePositions, orderDiffFilesForReview, sortDiffFiles } from './diff-file-order';

describe('diff-file-order', () => {
  it('orders dependencies before dependents, tests after source, and generated files last', () => {
    const files = [
      {
        path: 'pnpm-lock.yaml',
        additionLines: [],
        deletionLines: [],
      },
      {
        path: 'src/consumer.ts',
        additionLines: ['import { helper } from "./helper";'],
        deletionLines: [],
      },
      {
        path: 'src/helper.test.ts',
        additionLines: [],
        deletionLines: [],
      },
      {
        path: 'src/helper.ts',
        additionLines: ['export const helper = () => 1;'],
        deletionLines: [],
      },
    ];
    const ordered = orderDiffFilesForReview(files, (file) => file.path);
    expect(ordered.map((item) => item.path)).toEqual([
      'src/helper.ts',
      'src/consumer.ts',
      'src/helper.test.ts',
      'pnpm-lock.yaml',
    ]);
  });

  it('keeps directories contiguous and aligns tree positions with review order', () => {
    const ordered = sortDiffFiles([
      { path: 'pnpm-lock.yaml' },
      { path: 'src/app.test.ts' },
      { path: 'src/zebra.ts' },
      { path: 'README.md' },
      { path: 'src/alpha.ts' },
    ]);
    const paths = ordered.map((item) => item.path);
    expect(paths.indexOf('src/alpha.ts')).toBeLessThan(paths.indexOf('src/app.test.ts'));
    expect(paths.at(-1)).toBe('pnpm-lock.yaml');
    const positions = diffFileTreePositions(paths);
    expect(positions.get('src/')).toBe(positions.get('src/alpha.ts'));
  });
});
