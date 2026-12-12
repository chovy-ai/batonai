import { expect, it, vi } from 'vitest';
import { keyDown, renderUi } from '../../test-support/render-ui';
import { FileTree } from './file-tree';
import type { FileTreeNode } from './file-tree-types';

const nodes: readonly FileTreeNode[] = [
  { id: 'index', label: 'MEMORY.md', kind: 'file', icon: 'lock' },
  {
    id: 'feedback',
    label: 'feedback',
    kind: 'folder',
    children: [{ id: 'file', label: 'note.md', kind: 'file' }],
    count: 1,
  },
];

it('opens a folder and selects its file using arrow keys', async () => {
  const onSelect = vi.fn();
  const { container } = await renderUi(
    <FileTree label="记忆" nodes={nodes} selectedId="index" onSelect={onSelect} />,
  );
  const tree = container.querySelector('[role=tree]');
  expect(container.querySelectorAll('[role=treeitem]')).toHaveLength(2);
  await keyDown(tree, 'ArrowDown');
  await keyDown(tree, 'ArrowRight');
  expect(container.querySelector('[data-node=feedback]')?.getAttribute('aria-expanded')).toBe(
    'true',
  );
  await keyDown(tree, 'ArrowDown');
  expect(onSelect).toHaveBeenCalledExactlyOnceWith('file');
  await keyDown(tree, 'ArrowLeft');
  await keyDown(tree, 'ArrowLeft');
  expect(container.querySelector('[data-node=file]')).toBeNull();
});
