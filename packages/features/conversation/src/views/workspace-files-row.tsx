import { cn } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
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

const DEPTH_PADDING_CLASS = ['pl-2', 'pl-5', 'pl-8', 'pl-11', 'pl-14', 'pl-16'] as const;

type RowIconKind = 'code' | 'image' | 'spreadsheet' | 'text' | 'file';

const ROW_ICONS: Readonly<Record<RowIconKind, LucideIcon>> = {
  code: FileCode,
  image: Image,
  spreadsheet: FileSpreadsheet,
  text: FileText,
  file: File,
};

function resolveRowIconKind(name: string): RowIconKind {
  if (
    /\.(?:tsx?|jsx?|mjs|cjs|py|go|rs|json|css|scss|html|sh|yml|yaml|toml|sql|proto|xml|c|cpp|h|java|kt|swift|rb|php)$/i.test(
      name,
    )
  ) {
    return 'code';
  }
  if (/\.(?:png|jpe?g|gif|webp|svg|ico|bmp|avif)$/i.test(name)) {
    return 'image';
  }
  if (/\.(?:csv|tsv|xlsx?|ods)$/i.test(name)) {
    return 'spreadsheet';
  }
  if (/\.(?:md|mdx|markdown|txt|log|rst|env|gitignore|lock)$/i.test(name)) {
    return 'text';
  }
  return 'file';
}

export const WorkspaceFilesRow = memo(function WorkspaceFilesRow({
  item,
  depth,
  expanded,
  active,
  onClick,
}: WorkspaceFilesRowProps) {
  const isDirectory = item.kind === 'directory';
  const ChevronIcon = expanded ? ChevronDown : ChevronRight;
  const FolderIcon = expanded ? Folder : FolderClosed;
  const FileIcon = ROW_ICONS[resolveRowIconKind(item.name)];
  const paddingClass =
    DEPTH_PADDING_CLASS[Math.min(Math.max(depth, 0), DEPTH_PADDING_CLASS.length - 1)] ?? 'pl-2';

  return (
    <Button
      variant="ghost"
      size="xs"
      aria-current={active ? 'page' : undefined}
      aria-expanded={isDirectory ? expanded : undefined}
      data-entry-path={item.path}
      data-entry-kind={item.kind}
      onClick={onClick}
      className={cn(
        'h-7 w-full justify-start gap-1.5 pr-2 text-xs',
        active
          ? 'bg-tree-selected text-foreground [:hover,[data-pressed]]:bg-tree-selected'
          : '[:hover,[data-pressed]]:bg-tree-hover',
        paddingClass,
      )}
    >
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
      <span className="min-w-0 flex-1 truncate text-left">{item.name}</span>
    </Button>
  );
});
