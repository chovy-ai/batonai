import { type MouseEvent, memo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  File,
  FileCode,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderClosed,
  Image,
  type LucideIcon,
} from '../../icons';
import { cn } from '../../lib/cn';
import {
  classifyWorkspaceFileIcon,
  type WorkspaceFileEntry,
  type WorkspaceFileIconKind,
} from './workspace-files-types';

export interface FileTreeRowProps {
  readonly entry: WorkspaceFileEntry;
  readonly depth: number;
  readonly expanded: boolean;
  readonly active: boolean;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onDoubleClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

const FILE_ICONS: Readonly<Record<WorkspaceFileIconKind, LucideIcon>> = {
  code: FileCode,
  image: Image,
  spreadsheet: FileSpreadsheet,
  text: FileText,
  file: File,
};

export const FileTreeRow = memo(function FileTreeRow({
  entry,
  depth,
  expanded,
  active,
  onClick,
  onDoubleClick,
}: FileTreeRowProps) {
  const isDirectory = entry.kind === 'directory';
  const ChevronIcon = expanded ? ChevronDown : ChevronRight;
  const FolderIcon = expanded ? Folder : FolderClosed;
  const FileIcon = FILE_ICONS[classifyWorkspaceFileIcon(entry.name)];

  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      aria-expanded={isDirectory ? expanded : undefined}
      data-entry-path={entry.path}
      data-entry-kind={entry.kind}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      style={{ paddingLeft: `${depth * 14 + 8}px` }}
      className={cn(
        'relative flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-md pr-2 text-left text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        active
          ? 'bg-tree-selected font-medium text-foreground'
          : 'text-foreground/85 hover:bg-tree-hover hover:text-foreground',
      )}
    >
      {depth > 0 ? (
        <span
          aria-hidden="true"
          style={{ left: `${(depth - 1) * 14 + 14}px` }}
          className="pointer-events-none absolute top-0 bottom-0 w-px bg-tree-border"
        />
      ) : null}
      {isDirectory ? (
        <>
          <ChevronIcon className="size-3 shrink-0 text-muted-foreground/80" aria-hidden />
          <FolderIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </>
      ) : (
        <>
          <span className="size-3 shrink-0" aria-hidden />
          <FileIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </>
      )}
      <span className="min-w-0 flex-1 truncate">{entry.name}</span>
    </button>
  );
});
