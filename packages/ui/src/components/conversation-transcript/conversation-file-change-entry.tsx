import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FileText } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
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
      <FileText size={13} aria-hidden="true" className="shrink-0" />
      <span className="max-w-96 truncate font-mono">{compactWorkdir(path)}</span>
      {stats && (
        <span className="flex shrink-0 items-center gap-1 font-mono text-micro tabular-nums">
          <span className="text-diff-add-foreground">+{stats.additions}</span>
          <span className="text-diff-del-foreground">-{stats.deletions}</span>
        </span>
      )}
    </>
  );

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {onOpenFile ? (
        <Button variant="subtle" size="xs" onClick={handleOpen}>
          {content}
        </Button>
      ) : (
        <span className="inline-flex h-6 min-w-0 items-center gap-1.5 rounded-md bg-muted px-2 text-caption text-muted-foreground">
          {content}
        </span>
      )}
    </div>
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
