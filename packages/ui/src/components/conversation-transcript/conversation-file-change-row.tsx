import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ArrowUpRight, ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import type { ConversationFileChangeItem } from './conversation-file-change-entry';
import { ConversationFileDiff } from './conversation-file-diff';
import { compactWorkdir } from './conversation-turn-format';

const kinds = { add: 'A', delete: 'D', update: 'M', move: 'R' } as const;

export const ConversationFileChangeRow = memo(function ConversationFileChangeRow({
  file,
  onOpenFile,
}: {
  readonly file: ConversationFileChangeItem;
  readonly onOpenFile?: (path: string) => void;
}) {
  const t = useTranslator(uiMessages);
  const [open, setOpen] = useState(false);
  const toggle = usePersistCallback(() => {
    if (file.diff) {
      setOpen((previous) => !previous);
    } else {
      onOpenFile?.(file.path);
    }
  });
  const openFile = usePersistCallback(() => onOpenFile?.(file.movePath ?? file.path));
  const { path, stats, kind = 'update', movePath, diff } = file;
  const label = path.startsWith('/') || /^[A-Za-z]:[\\/]/.test(path) ? compactWorkdir(path) : path;
  return (
    <div className="min-w-0">
      <div
        data-slot="file-change-row"
        className={cn(
          'flex min-h-6 items-center rounded-md ps-2.75 hover:bg-hover',
          open && 'bg-selection [&_svg]:text-info-foreground',
        )}
      >
        <button
          type="button"
          onClick={toggle}
          aria-expanded={diff ? open : undefined}
          className="flex min-h-6 min-w-0 flex-1 items-center gap-1.75 text-start outline-none focus-visible:ring-shadow-task-selection"
        >
          <span
            data-slot="file-change-kind"
            aria-hidden="true"
            className={cn(
              'flex size-3.25 shrink-0 items-center justify-center rounded-sm font-mono text-[9px] font-semibold',
              kind === 'delete'
                ? 'bg-diff-del text-diff-del-foreground'
                : kind === 'add'
                  ? 'bg-diff-add text-diff-add-foreground'
                  : 'bg-info text-info-foreground',
            )}
          >
            {kinds[kind]}
          </span>
          <span
            data-slot="file-change-path"
            className={cn(
              'min-w-0 truncate font-mono text-[11.5px]/4 font-normal text-muted-foreground',
              (diff || stats) && 'flex-1',
            )}
          >
            {label}
            {movePath ? ` → ${movePath}` : ''}
          </span>
          {!diff && !stats && (
            <span className="rounded-sm bg-muted px-1.5 font-mono text-[9.5px] text-muted-foreground">
              {t('conversationNoDiff')}
            </span>
          )}
          {stats && (
            <span
              data-slot="file-change-stats"
              className="flex shrink-0 gap-1.5 font-mono text-micro font-semibold tabular-nums"
            >
              <span className="text-diff-add-foreground">+{stats.additions}</span>
              <span className="text-diff-del-foreground">-{stats.deletions}</span>
            </span>
          )}
          {file.evidence && (
            <span className="ms-auto truncate rounded-sm bg-warning px-1.5 font-mono text-stream-chip text-warning-foreground">
              {file.evidence}
            </span>
          )}
          {(diff || stats) && (
            <ChevronRight
              aria-hidden="true"
              size={12}
              className={cn('shrink-0 text-muted-foreground', open && 'rotate-90')}
            />
          )}
        </button>
        {onOpenFile && Boolean(diff || stats) && (
          <Button
            size="icon-xs"
            variant="ghost"
            onClick={openFile}
            aria-label={t('conversationOpenChange', { path })}
          >
            <ArrowUpRight size={12} />
          </Button>
        )}
      </div>
      {open && diff && (
        <div className="ps-7.75 pt-1.5 pb-px">
          <ConversationFileDiff patch={diff} onOpen={onOpenFile ? openFile : undefined} />
        </div>
      )}
    </div>
  );
});
