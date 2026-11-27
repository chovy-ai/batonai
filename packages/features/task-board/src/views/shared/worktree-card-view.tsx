import { useTranslator } from '@batonai/ui';
import { Badge, Button } from '@batonai/ui/components';
import { GitBranch } from '@batonai/ui/icons';
import { memo } from 'react';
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
  const dirtyCount = worktree?.dirtyFiles ?? 0;
  return (
    <section className="flex flex-col gap-1.75">
      <h3 className="px-0.5 text-micro font-semibold text-muted-foreground">
        {t('gitWorktreeHeading')}
      </h3>
      <div className="flex flex-col gap-2 rounded-lg ring-shadow bg-card px-2.5 pt-2.75 pb-4">
        {branchName && (
          <div className="flex min-w-0 items-center gap-1.25">
            <GitBranch size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="translate-y-px truncate font-mono text-micro font-semibold text-foreground">
              {branchName}
            </span>
          </div>
        )}

        {worktree && (
          <Badge
            variant={dirtyCount > 0 ? 'warning' : 'secondary'}
            size="xs"
            className="h-4.5 w-fit border-0 pl-2 pr-2.5 py-0 font-mono text-task-timer leading-3"
          >
            {dirtyCount > 0
              ? t('worktreeActiveDirty', { count: dirtyCount })
              : t('worktreeActiveClean')}
          </Badge>
        )}

        {worktreePath && (
          <span className="truncate font-mono text-task-timer leading-3 text-muted-foreground">
            {worktreePath}
          </span>
        )}

        {(onOpen || copyTarget || onRemove) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.75">
            {onOpen && (
              <Button
                size="compact-wide"
                variant="outline"
                disabled={opening || removing || !worktreePath}
                onClick={onOpen}
              >
                {t('openInEditor')}
              </Button>
            )}
            {copyTarget && (
              <Button size="compact" variant="outline" onClick={onCopy}>
                {copied ? t('copyPath') : t('copyAction')}
              </Button>
            )}
            {onRemove && (
              <Button size="compact" variant="destructive" disabled={removing} onClick={onRemove}>
                {t('cleanAction')}
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
});
