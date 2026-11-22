import {
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, FileText, Folder, Lock, Trash } from '../../icons';
import type { FileTreeNode, FileTreeRow } from './file-tree-types';
import { fileTreeKeyCommand, visibleFileTreeRows } from './file-tree-types';

export interface FileTreeProps {
  label: string;
  nodes: readonly FileTreeNode[];
  selectedId?: string;
  onSelect: (id: string) => void;
  defaultExpanded?: readonly string[];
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

  return (
    <div
      ref={tree}
      role="tree"
      tabIndex={rows.length > 0 ? 0 : undefined}
      aria-label={label}
      aria-activedescendant={activeId}
      data-slot="file-tree"
      className="baton-scrollbar group min-h-0 overflow-auto p-1.5 focus:outline-none"
      onKeyDown={keyDown}
    >
      {rows.map(({ node, level, index, total }) => {
        const folder = node.kind === 'folder';
        const open = folder && expanded.has(node.id);
        const Icon =
          node.icon === 'lock' ? Lock : node.icon === 'trash' ? Trash : folder ? Folder : FileText;
        return (
          <button
            key={node.id}
            type="button"
            tabIndex={-1}
            role="treeitem"
            id={rowId(id, node.id)}
            data-node={node.id}
            data-active={active?.node.id === node.id || undefined}
            aria-level={level}
            aria-posinset={index + 1}
            aria-setsize={total}
            aria-expanded={folder ? open : undefined}
            aria-selected={!folder ? node.id === selectedId : undefined}
            style={{ paddingInlineStart: `calc(var(--baton-space-unit) * ${2 + (level - 1) * 4})` }}
            onClick={click}
            className="flex h-8 w-full min-w-0 cursor-default text-left items-center gap-2 rounded-md pr-2 text-label hover:bg-muted aria-selected:bg-selection group-focus-visible:data-active:outline-2 group-focus-visible:data-active:-outline-offset-2 group-focus-visible:data-active:outline-ring"
          >
            <span className="w-3 shrink-0 text-muted-foreground">
              {folder && (
                <ChevronRight
                  size={12}
                  aria-hidden="true"
                  className={open ? 'rotate-90' : undefined}
                />
              )}
            </span>
            <Icon size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="truncate">{node.label}</span>
            {folder && node.count !== undefined && (
              <span className="ml-auto text-caption text-muted-foreground tabular-nums">
                {node.count}
              </span>
            )}
            {node.icon === 'lock' && <span className="sr-only">只读</span>}
          </button>
        );
      })}
    </div>
  );
});
