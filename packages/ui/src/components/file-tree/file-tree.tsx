import {
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type ReactNode,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FileTreeItem } from './file-tree-item';
import type { FileTreeNode, FileTreeRow } from './file-tree-types';
import { fileTreeKeyCommand, visibleFileTreeRows } from './file-tree-types';

export interface FileTreeProps {
  label: string;
  nodes: readonly FileTreeNode[];
  selectedId?: string;
  onSelect: (id: string) => void;
  defaultExpanded?: readonly string[];
  header?: ReactNode;
  search?: ReactNode;
  searchResults?: ReactNode;
  footer?: ReactNode;
}

function rowId(prefix: string, id: string): string {
  return `${prefix}-${encodeURIComponent(id)}`;
}

export const FileTree = memo(function FileTree({
  label,
  nodes,
  selectedId,
  onSelect,
  defaultExpanded,
  header,
  search,
  searchResults,
  footer,
}: FileTreeProps) {
  const id = useId();
  const tree = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(() => new Set(defaultExpanded));
  const [focusedId, setFocusedId] = useState<string>();
  const rows = useMemo(() => visibleFileTreeRows(nodes, expanded), [nodes, expanded]);
  const active =
    rows.find((row) => row.node.id === focusedId) ??
    rows.find((row) => row.node.id === selectedId) ??
    rows[0];
  const activeId = active ? rowId(id, active.node.id) : undefined;

  useLayoutEffect(() => {
    if (activeId && document.activeElement === tree.current) {
      document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeId]);

  const toggle = (nodeId: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };
  const focus = (row: FileTreeRow | undefined, select = true) => {
    if (!row) {
      return;
    }
    setFocusedId(row.node.id);
    if (select && row.node.kind === 'file') {
      onSelect(row.node.id);
    }
  };
  const activate = (row: FileTreeRow) => {
    focus(row);
    if (row.node.kind === 'folder') {
      toggle(row.node.id);
    }
  };
  const click = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const target = event.currentTarget.dataset.node;
    const row = rows.find(({ node }) => node.id === target);
    if (!row) {
      return;
    }
    tree.current?.focus({ preventScroll: true });
    activate(row);
  });
  const keyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (!active || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const command = fileTreeKeyCommand(event.key, rows, active, expanded);
    if (!command) {
      return;
    }
    if (command.action === 'toggle') {
      toggle(active.node.id);
    } else if (command.action === 'activate') {
      activate(active);
    } else {
      focus(command.row, command.select);
    }
    event.preventDefault();
  });

  const treeContent = (
    <div
      ref={tree}
      role="tree"
      tabIndex={rows.length > 0 ? 0 : undefined}
      aria-label={label}
      aria-activedescendant={activeId}
      data-slot="file-tree"
      className="baton-scrollbar group min-h-0 flex-1 overflow-auto px-4 focus:outline-none"
      onKeyDown={keyDown}
    >
      {rows.map((row) => (
        <FileTreeItem
          key={row.node.id}
          row={row}
          id={rowId(id, row.node.id)}
          active={active?.node.id === row.node.id}
          selected={row.node.id === selectedId}
          open={expanded.has(row.node.id)}
          onClick={click}
        />
      ))}
    </div>
  );
  return header || search || footer ? (
    <aside
      className="flex h-full min-h-0 w-full max-w-64 flex-col gap-3 border-r border-border bg-muted p-3"
      data-slot="file-tree-panel"
    >
      {header}
      {search}
      {searchResults ?? treeContent}
      {footer && <div className="mt-auto shrink-0 border-t border-border pt-3">{footer}</div>}
    </aside>
  ) : (
    treeContent
  );
});
