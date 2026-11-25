import type { Locale } from '@batonai/ui';
import type { FileTreeNode } from '@batonai/ui/components';
import type { MemoryEntry, MemorySelection, MemoryTrashEntry } from '../../agent/agent.interface';
import { formatAgentDate } from '../shared/agent-presentation';

export const rootSelection: MemorySelection = { kind: 'index' };
const indexFile: FileTreeNode = { id: 'index', label: 'MEMORY.md', kind: 'file', icon: 'lock' };
export const defaultExpandedFolders = ['feedback', 'project', 'project/general', 'reference'];

export function memorySelectionId(selection: MemorySelection): string {
  if (selection.kind === 'entry') {
    return `entry:${selection.path}`;
  }
  return selection.kind === 'trash' ? `trash:${selection.trashPath}` : 'index';
}

export function memorySelection(id: string): MemorySelection {
  if (id.startsWith('entry:')) {
    return { kind: 'entry', path: id.slice(6) };
  }
  if (id.startsWith('trash:')) {
    return { kind: 'trash', trashPath: id.slice(6) };
  }
  return rootSelection;
}

interface MemoryTreeFile {
  id: string;
  segments: readonly string[];
}

function folder(id: string, label: string, files: readonly MemoryTreeFile[]): FileTreeNode {
  const children: FileTreeNode[] = [];
  const folders = new Map<string, MemoryTreeFile[]>();
  for (const { id: fileId, segments } of files) {
    const [segment, ...rest] = segments;
    if (!segment) {
      continue;
    }
    if (!rest.length) {
      children.push({ kind: 'file', id: fileId, label: segment });
    } else {
      const group = folders.get(segment) ?? [];
      group.push({ id: fileId, segments: rest });
      folders.set(segment, group);
    }
  }
  for (const [segment, group] of folders) {
    children.push(folder(`${id}/${segment}`, segment, group));
  }
  return { id, label, kind: 'folder', count: files.length, children };
}

export function memoryTreeNodes(
  categories: ReadonlyMap<string, readonly MemoryEntry[]>,
  trash: readonly MemoryTrashEntry[],
  locale?: Locale,
): readonly FileTreeNode[] {
  const names = new Set(['feedback', 'project', 'reference', ...categories.keys()]);
  const nodes = [...names].map((category) => {
    const files = (categories.get(category) ?? []).map(({ path }) => ({
      id: memorySelectionId({ kind: 'entry', path }),
      segments: path.split('/').slice(1),
    }));
    const node = folder(category, category, files);
    if (
      node.kind === 'folder' &&
      category === 'project' &&
      !node.children.some(({ id }) => id === 'project/general')
    ) {
      return { ...node, children: [folder('project/general', 'general', []), ...node.children] };
    }
    return node;
  });
  const trashNodes = folder(
    '.trash',
    '.trash',
    trash.map(({ trashPath, originalPath, deletedAt }) => ({
      id: memorySelectionId({ kind: 'trash', trashPath }),
      segments: [formatAgentDate(deletedAt, locale), ...originalPath.split('/')],
    })),
  );
  return [indexFile, ...nodes, { ...trashNodes, icon: 'trash' }];
}
