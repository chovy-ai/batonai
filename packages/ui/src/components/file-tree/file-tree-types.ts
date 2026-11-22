export type FileTreeNode =
  | { id: string; label: string; kind: 'file'; icon?: 'lock' | 'trash' }
  | {
      id: string;
      label: string;
      kind: 'folder';
      children: readonly FileTreeNode[];
      count?: number;
      icon?: 'lock' | 'trash';
    };

export interface FileTreeRow {
  node: FileTreeNode;
  parent?: string;
  level: number;
  index: number;
  total: number;
}

export function visibleFileTreeRows(
  nodes: readonly FileTreeNode[],
  expanded: ReadonlySet<string>,
  level = 1,
  parent?: string,
): FileTreeRow[] {
  return nodes.flatMap((node, index) => {
    const row = { node, parent, level, index, total: nodes.length };
    return node.kind === 'folder' && expanded.has(node.id)
      ? [row, ...visibleFileTreeRows(node.children, expanded, level + 1, node.id)]
      : [row];
  });
}

type FileTreeCommand =
  | { action: 'toggle' }
  | { action: 'activate' }
  | { action: 'focus'; row: FileTreeRow | undefined; select: boolean };

function focus(row: FileTreeRow | undefined, select = true): FileTreeCommand {
  return { action: 'focus', row, select };
}

function right(rows: readonly FileTreeRow[], current: FileTreeRow, open: boolean): FileTreeCommand {
  if (current.node.kind !== 'folder') {
    return focus(undefined);
  }
  if (!open) {
    return { action: 'toggle' };
  }
  const child = rows[rows.indexOf(current) + 1];
  return focus(child?.parent === current.node.id ? child : undefined);
}

export function fileTreeKeyCommand(
  key: string,
  rows: readonly FileTreeRow[],
  current: FileTreeRow,
  expanded: ReadonlySet<string>,
): FileTreeCommand | undefined {
  switch (key) {
    case 'ArrowUp':
      return focus(rows[rows.indexOf(current) - 1]);
    case 'ArrowDown':
      return focus(rows[rows.indexOf(current) + 1]);
    case 'Home':
      return focus(rows[0]);
    case 'End':
      return focus(rows.at(-1));
    case 'ArrowRight':
      return right(rows, current, expanded.has(current.node.id));
    case 'ArrowLeft':
      return current.node.kind === 'folder' && expanded.has(current.node.id)
        ? { action: 'toggle' }
        : focus(
            rows.find(({ node }) => node.id === current.parent),
            false,
          );
    case ' ':
    case 'Enter':
      return { action: 'activate' };
    default:
      return undefined;
  }
}
