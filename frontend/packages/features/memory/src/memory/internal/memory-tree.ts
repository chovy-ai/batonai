import {
  MEMORY_INDEX_PATH,
  type MemoryEntry,
  type MemoryTreeNode,
} from '../contract/memory.interface';

interface MutableTreeNode {
  readonly kind: 'directory' | 'file';
  readonly name: string;
  readonly path: string;
  title?: string;
  size: number;
  updatedAt?: string;
  readonly children: Map<string, MutableTreeNode>;
}

export function buildMemoryFileTree(
  entries: readonly MemoryEntry[],
  hasIndex: boolean,
): readonly MemoryTreeNode[] {
  const root = new Map<string, MutableTreeNode>();

  if (hasIndex) {
    root.set(MEMORY_INDEX_PATH, {
      kind: 'file',
      name: MEMORY_INDEX_PATH,
      path: MEMORY_INDEX_PATH,
      title: 'Index',
      size: 0,
      children: new Map(),
    });
  }

  for (const entry of entries) {
    const parts = entry.path.split('/').filter(Boolean);
    if (parts.length === 0) {
      continue;
    }
    let current = root;
    let prefix = '';
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) {
        continue;
      }
      prefix = prefix ? `${prefix}/${part}` : part;
      const isLeaf = i === parts.length - 1;
      const existing = current.get(part);
      if (isLeaf) {
        current.set(part, {
          kind: 'file',
          name: part,
          path: entry.path,
          title: entry.title,
          size: entry.size,
          updatedAt: entry.updatedAt,
          children: existing?.children ?? new Map(),
        });
      } else {
        const dirNode: MutableTreeNode = existing ?? {
          kind: 'directory',
          name: part,
          path: prefix,
          size: 0,
          children: new Map(),
        };
        dirNode.size += entry.size;
        current.set(part, dirNode);
        current = dirNode.children;
      }
    }
  }

  return sortNodes(root, true);
}

function sortNodes(map: Map<string, MutableTreeNode>, isRoot: boolean): MemoryTreeNode[] {
  return [...map.values()]
    .map<MemoryTreeNode>((node) => ({
      kind: node.kind,
      name: node.name,
      path: node.path,
      title: node.title,
      size: node.size,
      updatedAt: node.updatedAt,
      children: sortNodes(node.children, false),
    }))
    .sort((a, b) => {
      if (isRoot) {
        if (a.path === MEMORY_INDEX_PATH && b.path !== MEMORY_INDEX_PATH) {
          return -1;
        }
        if (b.path === MEMORY_INDEX_PATH && a.path !== MEMORY_INDEX_PATH) {
          return 1;
        }
      }
      if (a.kind !== b.kind) {
        return a.kind === 'directory' ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
}
