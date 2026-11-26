import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { GitDiff } from '../../icons';
import { cn } from '../../lib/cn';

export interface ConversationChangeFile {
  readonly path: string;
  readonly name: string;
  readonly directory?: string;
  readonly kind: 'add' | 'delete' | 'update' | 'move';
  readonly additions?: number;
  readonly deletions?: number;
}

export interface ConversationChangeListProps {
  readonly files: readonly ConversationChangeFile[];
  readonly selectedPath?: string;
  readonly onSelectPath: (path: string) => void;
}

export const ConversationChangeList = memo(function ConversationChangeList({
  files,
  selectedPath,
  onSelectPath,
}: ConversationChangeListProps) {
  const t = useTranslator(uiMessages);
  const handleSelect = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const nextPath = event.currentTarget.dataset.path;
    if (nextPath) {
      onSelectPath(nextPath);
    }
  });

  if (files.length === 0) {
    return null;
  }

  return (
    <ul
      data-slot="conversation-change-list"
      aria-label={t('conversationChangedFiles')}
      className="grid min-w-0 gap-0.5 border-b border-divider pb-2"
    >
      {files.map((file) => {
        const selected = file.path === selectedPath;
        const additions = file.additions ?? 0;
        const deletions = file.deletions ?? 0;
        return (
          <li key={file.path} className="min-w-0">
            <button
              type="button"
              data-path={file.path}
              data-selected={selected || undefined}
              onClick={handleSelect}
              className="flex h-7 w-full min-w-0 items-center gap-1.5 rounded-md px-2 text-start text-caption motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring data-selected:bg-selection"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-3 shrink-0 items-center justify-center',
                  selected ? 'text-accent-subtle' : 'text-muted-foreground',
                )}
              >
                <GitDiff size={12} />
              </span>
              <span
                className={cn(
                  'min-w-0 flex-1 truncate font-mono text-[11px]',
                  selected ? 'font-medium text-foreground' : 'font-normal text-muted-foreground',
                )}
              >
                {file.name}
                {file.directory && (
                  <span className="ml-1.5 font-mono text-[10.5px] font-normal text-muted-foreground">
                    {file.directory}
                  </span>
                )}
              </span>
              {(additions > 0 || deletions > 0) && (
                <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] tabular-nums">
                  {additions > 0 && <span className="text-diff-add-foreground">+{additions}</span>}
                  {deletions > 0 && <span className="text-diff-del-foreground">-{deletions}</span>}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
});
