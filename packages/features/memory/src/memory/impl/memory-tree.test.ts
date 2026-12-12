import { describe, expect, it } from 'vitest';
import { buildMemoryFileTree } from './memory-tree';

describe('buildMemoryFileTree', () => {
  it('pins MEMORY.md first, groups directories before files, and sorts alphabetically', () => {
    const tree = buildMemoryFileTree([
      { path: 'topics/go.md', size: 300 },
      { path: 'notes/2026-12-12-foo.md', size: 120 },
      { path: 'marks/2026-12-12.md', size: 40 },
      { path: 'MEMORY.md', size: 512 },
      { path: 'README.md', size: 64 },
    ]);

    expect(tree.map((node) => `${node.kind}:${node.name}`)).toEqual([
      'file:MEMORY.md',
      'directory:marks',
      'directory:notes',
      'directory:topics',
      'file:README.md',
    ]);
    expect(tree[2]?.children[0]).toMatchObject({
      kind: 'file',
      name: '2026-12-12-foo.md',
      path: 'notes/2026-12-12-foo.md',
      size: 120,
    });
  });
});
