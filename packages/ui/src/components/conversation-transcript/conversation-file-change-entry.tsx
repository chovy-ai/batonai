import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, GitDiff } from '../../icons';
import { cn } from '../../lib/cn';
import { compactWorkdir, type DiffLineStats } from './conversation-turn-format';

export interface ConversationFileChangeItem {
  readonly path: string;
  readonly stats?: DiffLineStats;
}

export interface ConversationFileChangeEntryProps {
  readonly files: readonly ConversationFileChangeItem[];
  readonly onOpenFile?: (path: string) => void;
  readonly className?: string;
}

const FileChangeRow = memo(function FileChangeRow({
  path,
  stats,
  onOpenFile,
}: {
  readonly path: string;
  readonly stats?: DiffLineStats;
  readonly onOpenFile?: (path: string) => void;
}) {
  const handleOpen = usePersistCallback(() => {
    onOpenFile?.(path);
  });

  const content = (
    <>
      <GitDiff size={11} aria-hidden="true" className="shrink-0 text-accent-subtle" />
      <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] leading-snug text-foreground">
        {compactWorkdir(path)}
      </span>
      {stats && (
        <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-medium tabular-nums">
          <span className="text-diff-add-foreground">+{stats.additions}</span>
          <span className="text-diff-del-foreground">-{stats.deletions}</span>
        </span>
      )}
      {onOpenFile && (
        <ChevronRight size={11} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      )}
    </>
  );

  const rowClass =
    'flex min-h-5 w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-start';

  return onOpenFile ? (
    <button
      type="button"
      onClick={handleOpen}
      className={cn(
        rowClass,
        'motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring',
      )}
    >
      {content}
    </button>
  ) : (
    <div className={rowClass}>{content}</div>
  );
});

export const ConversationFileChangeEntry = memo(function ConversationFileChangeEntry({
  files,
  onOpenFile,
  className,
}: ConversationFileChangeEntryProps) {
  if (files.length === 0) {
    return null;
  }

  return (
    <div
      data-slot="conversation-file-change-entry"
      className={cn('grid min-w-0 gap-0.5', className)}
    >
      {files.map(({ path, stats }) => (
        <FileChangeRow key={path} path={path} stats={stats} onOpenFile={onOpenFile} />
      ))}
    </div>
  );
});
