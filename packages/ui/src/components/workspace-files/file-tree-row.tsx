import { type MouseEvent, memo } from 'react';
import { ChevronDown, ChevronRight, FileCode, FileText, Folder, FolderClosed } from '../../icons';
import { cn } from '../../lib/cn';
import type { WorkspaceFileEntry } from './workspace-files-types';

export interface FileTreeRowProps {
  readonly entry: WorkspaceFileEntry;
  readonly depth: number;
  readonly expanded: boolean;
  readonly active: boolean;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onDoubleClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const FileTreeRow = memo(function FileTreeRow({
  entry,
  depth,
  expanded,
  active,
  onClick,
  onDoubleClick,
}: FileTreeRowProps) {
  const isCode = /\.(tsx?|jsx?|py|go|rs|json|css|html|sh)$/i.test(entry.name);
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      data-entry-path={entry.path}
      data-entry-kind={entry.kind}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
      className={cn(
        'flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-md pr-2 text-left text-xs transition-colors',
        active ? 'bg-accent font-medium text-foreground' : 'text-foreground/90 hover:bg-accent/60',
      )}
    >
      {entry.kind === 'directory' ? (
        <>
          {expanded ? (
            <ChevronDown className="size-3 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <ChevronRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
          )}
          {expanded ? (
            <Folder className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <FolderClosed className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )}
        </>
      ) : (
        <>
          <span className="size-3 shrink-0" aria-hidden />
          {isCode ? (
            <FileCode className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )}
        </>
      )}
      <span className="min-w-0 flex-1 truncate">{entry.name}</span>
    </button>
  );
});
