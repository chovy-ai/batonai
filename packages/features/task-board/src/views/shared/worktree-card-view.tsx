import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button } from '@batonai/ui/components';
import { ChevronDown, ChevronRight, GitBranch } from '@batonai/ui/icons';
import { memo, useState } from 'react';
import { taskBoardMessages } from '../i18n';
import type { WorktreeViewProps } from './issue-worktree-section';

export const WorktreeCardView = memo(function WorktreeCardView({
  branchName,
  worktreePath,
  worktree,
  copyTarget,
  removing,
  opening,
  copied,
  onOpen,
  onCopy,
  onRemove,
}: WorktreeViewProps) {
  const t = useTranslator(taskBoardMessages);
  const [open, setOpen] = useState(true);
  const toggle = usePersistCallback(() => setOpen((value) => !value));
  const dirtyCount = worktree?.dirtyFiles ?? 0;
  return (
    <section className="flex flex-col gap-1.75">
      <div className="h-5 self-start">
        <Button size="inline" variant="subtle" aria-expanded={open} onClick={toggle}>
          <span className="min-w-19.75 text-left text-task-property font-semibold">
            {t('gitWorktreeHeading')}
          </span>
          {open ? (
            <ChevronDown
              size={12}
              strokeWidth={1.85}
              aria-hidden="true"
              className="translate-y-px text-faint-foreground"
            />
          ) : (
            <ChevronRight
              size={12}
              strokeWidth={1.85}
              aria-hidden="true"
              className="translate-y-px text-faint-foreground"
            />
          )}
        </Button>
      </div>
      {open && (
        <div className="flex flex-col h-32 rounded-lg ring-shadow bg-card px-2.5 pt-2.75 pb-3">
          {branchName && (
            <div className="flex min-w-0 h-4 shrink-0 items-center gap-1.5">
              <GitBranch
                size={14}
                strokeWidth={1.85}
                aria-hidden="true"
                className="shrink-0 text-subtle-foreground"
              />
              <span className="truncate font-mono text-task-property leading-4 font-semibold text-foreground">
                {branchName}
              </span>
            </div>
          )}

          {worktree && (
            <Badge
              variant={dirtyCount > 0 ? 'warning' : 'secondary'}
              size="xs"
              className="mt-1.75 h-5.25 min-w-43.75 shrink-0 w-fit rounded-(--baton-radius-thumbnail) px-2 py-0 font-mono text-task-chip leading-4"
            >
              <span className="-translate-y-px">
                {dirtyCount > 0
                  ? t('worktreeActiveDirty', { count: dirtyCount })
                  : t('worktreeActiveClean')}
              </span>
            </Badge>
          )}

          {worktreePath && (
            <span className="mt-1.25 shrink-0 truncate font-mono text-task-chip leading-4 text-muted-foreground">
              {worktreePath}
            </span>
          )}

          {(onOpen || copyTarget || onRemove) && (
            <div className="mt-3 flex shrink-0 flex-wrap items-center gap-1.5">
              {onOpen && (
                <span className="grid min-w-26.25">
                  <Button
                    size="task-xs"
                    variant="outline"
                    disabled={opening || removing || !worktreePath}
                    onClick={onOpen}
                  >
                    <span className="-translate-y-px">{t('openInEditor')}</span>
                  </Button>
                </span>
              )}
              {copyTarget && (
                <span className="grid min-w-12.75">
                  <Button size="task-xs" variant="outline" onClick={onCopy}>
                    <span className="-translate-y-px">
                      {copied ? t('copyPath') : t('copyAction')}
                    </span>
                  </Button>
                </span>
              )}
              {onRemove && (
                <span className="grid min-w-13.75">
                  <Button
                    size="task-xs"
                    variant="destructive"
                    disabled={removing}
                    onClick={onRemove}
                  >
                    <span className="-translate-y-px">{t('cleanAction')}</span>
                  </Button>
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
});
