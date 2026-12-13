import { useService } from '@batonai/bedrock/di/react';
import { cn, usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ScrollArea } from '@batonai/ui/components';
import { ChevronDown, ChevronRight, FileText, Folder } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useState } from 'react';
import { IMemoryService, type MemoryTreeNode } from '../memory/memory.interface';
import { formatMemoryBytes } from './memory-format';
import { memoryMessages } from './memory-i18n';

const DEPTH_PADDING = ['pl-2', 'pl-5', 'pl-8', 'pl-11', 'pl-14'] as const;

function depthClass(depth: number): string {
  return DEPTH_PADDING[Math.min(depth, DEPTH_PADDING.length - 1)] ?? 'pl-14';
}

interface TreeBranchProps {
  readonly nodes: readonly MemoryTreeNode[];
  readonly depth: number;
  readonly collapsed: ReadonlySet<string>;
  readonly selectedPath: string | null;
  readonly onDirClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onFileClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

function TreeBranch({
  nodes,
  depth,
  collapsed,
  selectedPath,
  onDirClick,
  onFileClick,
}: TreeBranchProps) {
  const indent = depthClass(depth);
  return (
    <div className="flex flex-col gap-0.5">
      {nodes.map((node) => {
        const isCollapsed = collapsed.has(node.path);
        if (node.kind === 'directory') {
          return (
            <div key={node.path}>
              <Button
                variant="ghost"
                size="xs"
                data-path={node.path}
                onClick={onDirClick}
                className={cn(
                  'h-7 w-full justify-start gap-1.5 pr-2 text-left text-xs text-muted-foreground hover:text-foreground [:hover,[data-pressed]]:bg-tree-hover',
                  indent,
                )}
              >
                {isCollapsed ? (
                  <ChevronRight className="size-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="size-3.5 shrink-0" />
                )}
                <Folder className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-medium">{node.name}</span>
              </Button>
              {!isCollapsed && node.children.length > 0 ? (
                <TreeBranch
                  nodes={node.children}
                  depth={depth + 1}
                  collapsed={collapsed}
                  selectedPath={selectedPath}
                  onDirClick={onDirClick}
                  onFileClick={onFileClick}
                />
              ) : null}
            </div>
          );
        }
        const selected = selectedPath === node.path;
        return (
          <Button
            key={node.path}
            variant="ghost"
            size="xs"
            data-path={node.path}
            onClick={onFileClick}
            className={cn(
              'h-7 w-full justify-start gap-1.5 pr-2 text-left text-xs font-normal',
              indent,
              selected
                ? 'bg-tree-selected text-foreground font-medium [:hover,[data-pressed]]:bg-tree-selected'
                : '[:hover,[data-pressed]]:bg-tree-hover',
            )}
          >
            <FileText className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{node.name}</span>
            <span className="shrink-0 text-2xs text-muted-foreground">
              {formatMemoryBytes(node.size)}
            </span>
          </Button>
        );
      })}
    </div>
  );
}

export const MemoryFileTree = observer(function MemoryFileTree() {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

  const handleDirClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.path;
    if (!path) {
      return;
    }
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  });

  const handleFileClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.path;
    if (path) {
      void memory.selectFile(path);
    }
  });

  if (memory.model.fileTree.length === 0) {
    return (
      <div className="px-3 py-6 text-center text-xs text-muted-foreground">{t('emptyFiles')}</div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-2">
        <TreeBranch
          nodes={memory.model.fileTree}
          depth={0}
          collapsed={collapsed}
          selectedPath={memory.model.selectedFilePath}
          onDirClick={handleDirClick}
          onFileClick={handleFileClick}
        />
      </div>
    </ScrollArea>
  );
});
