import { cn } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { ChevronDown, ChevronRight, FileText, Folder } from '@batonai/ui/icons';
import type { MouseEvent } from 'react';
import type { MemoryTreeNode } from '../memory/contract/memory.interface';
import { formatMemoryBytes } from './memory-format';

export interface MemoryTreeRowProps {
  readonly node: MemoryTreeNode;
  readonly depth: number;
  readonly selectedPath: string | null;
  readonly collapsed: ReadonlySet<string>;
  readonly onToggleDir: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onSelectFile: (event: MouseEvent<HTMLButtonElement>) => void;
}

export function MemoryTreeRow({
  node,
  depth,
  selectedPath,
  collapsed,
  onToggleDir,
  onSelectFile,
}: MemoryTreeRowProps) {
  const isCollapsed = collapsed.has(node.path);
  const isSelected = node.kind === 'file' && selectedPath === node.path;

  if (node.kind === 'directory') {
    return (
      <li>
        <Button
          variant="ghost"
          size="xs"
          data-dir-path={node.path}
          onClick={onToggleDir}
          className="h-auto w-full justify-start gap-1.5 py-1.5 pr-2 text-left text-xs font-normal text-muted-foreground"
        >
          <span className="inline-flex shrink-0 items-center" style={{ paddingLeft: depth * 12 }}>
            {isCollapsed ? (
              <ChevronRight className="size-3 shrink-0" aria-hidden />
            ) : (
              <ChevronDown className="size-3 shrink-0" aria-hidden />
            )}
          </span>
          <Folder className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{node.name}</span>
        </Button>
        {!isCollapsed && node.children.length > 0 ? (
          <ul>
            {node.children.map((child) => (
              <MemoryTreeRow
                key={child.path}
                node={child}
                depth={depth + 1}
                selectedPath={selectedPath}
                collapsed={collapsed}
                onToggleDir={onToggleDir}
                onSelectFile={onSelectFile}
              />
            ))}
          </ul>
        ) : null}
      </li>
    );
  }

  return (
    <li>
      <Button
        variant="ghost"
        size="xs"
        data-file-path={node.path}
        onClick={onSelectFile}
        className={cn(
          'h-auto w-full justify-start gap-1.5 py-1.5 pr-2 text-left text-xs font-normal',
          isSelected && 'bg-accent text-accent-foreground font-medium',
        )}
      >
        <span className="inline-flex shrink-0 items-center" style={{ paddingLeft: depth * 12 + 4 }}>
          <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 truncate">{node.title || node.name}</span>
        {node.size > 0 ? (
          <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
            {formatMemoryBytes(node.size)}
          </span>
        ) : null}
      </Button>
    </li>
  );
}
