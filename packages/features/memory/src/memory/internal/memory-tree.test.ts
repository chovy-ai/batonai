import { describe, expect, it } from 'vitest';
import { buildMemoryFileTree } from './memory-tree';

describe('buildMemoryFileTree', () => {
  it('places MEMORY.md first, groups directories before files, and accumulates sizes', () => {
    const tree = buildMemoryFileTree(
      [
        {
          path: 'notes/z.md',
          title: 'Z',
          description: '',
          body: '',
          source: 'user',
          document: '',
          size: 20,
        },
        {
          path: 'notes/a.md',
          title: 'A',
          description: '',
          body: '',
          source: 'user',
          document: '',
          size: 10,
        },
        {
          path: 'profile.md',
          title: 'Profile',
          description: '',
          body: '',
          source: 'user',
          document: '',
          size: 30,
        },
      ],
      true,
    );

    expect(tree.map((node) => node.path)).toEqual(['MEMORY.md', 'notes', 'profile.md']);
    expect(tree[1]?.size).toBe(30);
    expect(tree[1]?.children.map((node) => node.path)).toEqual(['notes/a.md', 'notes/z.md']);
  });
});
