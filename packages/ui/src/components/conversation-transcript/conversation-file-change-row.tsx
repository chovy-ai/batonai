import { memo, useState } from 'react';
import { useDisclosurePresence } from '../../hooks/use-disclosure-presence';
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
const kindStyles = {
  add: 'bg-diff-add text-diff-add-foreground',
  delete: 'bg-diff-del text-diff-del-foreground',
  update: 'bg-info text-info-foreground',
  move: 'bg-info text-info-foreground',
};

export const ConversationFileChangeRow = memo(function ConversationFileChangeRow({
  file,
  onOpenFile,
}: {
  readonly file: ConversationFileChangeItem;
  readonly onOpenFile?: (path: string) => void;
}) {
  const t = useTranslator(uiMessages);
  const [open, setOpen] = useState(false);
  const present = useDisclosurePresence(open);
  const toggle = usePersistCallback(() => {
    if (file.diff) {
      setOpen((previous) => !previous);
    } else {
      onOpenFile?.(file.path);
    }
  });
  const openFile = usePersistCallback(() => onOpenFile?.(file.movePath ?? file.path));
  const { path, stats, kind = 'update', movePath, diff } = file;
  const hasChangeDetails = Boolean(diff || stats);
  const label = path.startsWith('/') || /^[A-Za-z]:[\\/]/.test(path) ? compactWorkdir(path) : path;
  return (
    <div className="min-w-0">
      <div
        data-slot="file-change-row"
        className={cn(
          'relative isolate flex min-h-6 items-center rounded-md ps-2.5',
          open
            ? 'min-h-7 before:pointer-events-none before:absolute before:inset-y-0 before:start-1.25 before:end-0 before:-z-10 before:rounded-md before:bg-selection'
            : 'hover:bg-hover',
        )}
      >
        <button
          type="button"
          onClick={toggle}
          aria-expanded={diff ? open : undefined}
          className={cn(
            'flex min-h-6 min-w-0 flex-1 items-center gap-2.25 text-start outline-none focus-visible:ring-shadow-task-selection',
            hasChangeDetails && 'pe-0.5',
          )}
        >
          <span
            data-slot="file-change-kind"
            aria-hidden="true"
            className={cn(
              'flex size-4.5 shrink-0 items-center justify-center rounded-sm font-mono text-stream-chip font-normal',
              kindStyles[kind],
            )}
          >
            <span className="question-key-baseline">{kinds[kind]}</span>
          </span>
          <span
            data-slot="file-change-path"
            className={cn(
              'min-w-0 truncate translate-y-[0.3px] font-mono text-stream-action/4 font-normal text-muted-foreground',
              hasChangeDetails && 'flex-1',
            )}
          >
            {label}
            {movePath ? ` → ${movePath}` : ''}
          </span>
          {!diff && !stats && (
            <span className="h-5.25 translate-y-[0.4px] rounded-(--baton-radius-project-compact) bg-muted px-1.5 font-mono text-stream-timestamp font-normal text-muted-foreground">
              {t('conversationNoDiff')}
            </span>
          )}
          {stats && (
            <span
              data-slot="file-change-stats"
              className="me-0.75 flex shrink-0 gap-1.5 font-mono text-caption font-normal tabular-nums"
            >
              <span className="text-diff-add-foreground">+{stats.additions}</span>
              <span className="text-diff-del-foreground">-{stats.deletions}</span>
            </span>
          )}
          {file.evidence && (
            <span className="ms-auto inline-flex w-[calc-size(max-content,round(nearest,size_+_16px,1px))] justify-center translate-y-[0.4px] rounded-(--baton-radius-project-compact) bg-warning font-mono h-5.25 text-stream-timestamp text-warning-foreground">
              <span className="truncate">{file.evidence}</span>
            </span>
          )}
          {hasChangeDetails && (
            <ChevronRight
              aria-hidden="true"
              size={12}
              className={cn(
                'shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel',
                open && 'rotate-90',
              )}
            />
          )}
        </button>
        {onOpenFile && hasChangeDetails && (
          <Button
            size="icon-xs"
            variant="ghost"
            onClick={openFile}
            aria-label={t('conversationOpenChange', { path })}
          >
            <ArrowUpRight size={12} className={cn('size-3', open && 'text-info-foreground')} />
          </Button>
        )}
      </div>
      {diff && (
        <div
          data-slot="conversation-file-disclosure"
          inert={!open}
          aria-hidden={!open}
          className={cn(
            'grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel',
            open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="min-h-0 overflow-hidden">
            {present && (
              <div className="ps-9.25 pt-1.5">
                <ConversationFileDiff patch={diff} onOpen={onOpenFile ? openFile : undefined} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
