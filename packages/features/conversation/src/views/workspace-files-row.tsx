import { cn } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import {
  ChevronDown,
  ChevronRight,
  FileCode,
  FileText,
  Folder,
  FolderClosed,
} from '@batonai/ui/icons';
import { type MouseEvent, memo } from 'react';
import type { DirItem } from './use-workspace-files-tree';

export interface WorkspaceFilesRowProps {
  readonly item: DirItem;
  readonly depth: number;
  readonly expanded: boolean;
  readonly active: boolean;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const WorkspaceFilesRow = memo(function WorkspaceFilesRow({
  item,
  depth,
  expanded,
  active,
  onClick,
}: WorkspaceFilesRowProps) {
  const isCode = /\.(tsx?|jsx?|py|go|rs|json|css|html|sh)$/i.test(item.name);
  return (
    <Button
      variant={active ? 'secondary' : 'ghost'}
      size="xs"
      data-entry-path={item.path}
      data-entry-kind={item.kind}
      onClick={onClick}
      className={cn(
        'h-7 w-full justify-start gap-1.5 px-2 text-xs',
        depth > 0 && 'pl-5',
        depth > 1 && 'pl-8',
      )}
    >
      {item.kind === 'directory' ? (
        <>
          {expanded ? (
            <ChevronDown className="size-3 shrink-0" aria-hidden />
          ) : (
            <ChevronRight className="size-3 shrink-0" aria-hidden />
          )}
          {expanded ? (
            <Folder className="size-3.5 shrink-0" aria-hidden />
          ) : (
            <FolderClosed className="size-3.5 shrink-0" aria-hidden />
          )}
        </>
      ) : (
        <>
          <span className="size-3 shrink-0" aria-hidden />
          {isCode ? (
            <FileCode className="size-3.5 shrink-0" aria-hidden />
          ) : (
            <FileText className="size-3.5 shrink-0" aria-hidden />
          )}
        </>
      )}
      <span className="min-w-0 flex-1 truncate text-left">{item.name}</span>
    </Button>
  );
});
