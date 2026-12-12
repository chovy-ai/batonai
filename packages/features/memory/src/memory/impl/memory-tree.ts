import type { MemoryFile, MemoryOwnerKind, MemoryTreeNode } from '../memory.interface';

interface MutableTreeNode {
  readonly kind: 'directory' | 'file';
  readonly name: string;
  readonly path: string;
  size: number;
  updatedAt?: string;
  readonly children: Map<string, MutableTreeNode>;
}

export function memoryStoreKey(ownerKind: MemoryOwnerKind, ownerId: string): string {
  return `${ownerKind}:${ownerId}`;
}

export function buildMemoryFileTree(files: readonly MemoryFile[]): readonly MemoryTreeNode[] {
  const root = new Map<string, MutableTreeNode>();

  for (const file of files) {
    const parts = file.path.split('/').filter(Boolean);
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
          path: file.path,
          size: file.size,
          updatedAt: file.updatedAt,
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
        dirNode.size += file.size;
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
      size: node.size,
      updatedAt: node.updatedAt,
      children: sortNodes(node.children, false),
    }))
    .sort((a, b) => {
      if (isRoot) {
        if (a.path === 'MEMORY.md' && b.path !== 'MEMORY.md') {
          return -1;
        }
        if (b.path === 'MEMORY.md' && a.path !== 'MEMORY.md') {
          return 1;
        }
      }
      if (a.kind !== b.kind) {
        return a.kind === 'directory' ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
}
