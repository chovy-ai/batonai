import { useTranslator } from '@batonai/ui';
import { Badge, Button } from '@batonai/ui/components';
import { GitBranch } from '@batonai/ui/icons';
import { memo } from 'react';
import { taskBoardMessages } from '../i18n';
import type { WorktreeViewProps } from './issue-worktree-section';

export const WorktreeCompactView = memo(function WorktreeCompactView({
  branchName,
  worktreePath,
  worktree,
  opening,
  removing,
  onOpen,
}: WorktreeViewProps) {
  const t = useTranslator(taskBoardMessages);
  const dirtyCount = worktree?.dirtyFiles ?? 0;
  return (
    <div className="flex min-h-9 min-w-0 items-center justify-between gap-2 rounded-lg ring-shadow bg-attachment pl-2.5 pr-1.5 py-1">
      <div className="flex min-w-0 items-center gap-1.25">
        <GitBranch size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        {branchName && (
          <span className="mr-1.5 translate-y-0.25 truncate font-mono text-micro font-medium text-foreground">
            {branchName}
          </span>
        )}
        {worktree && (
          <Badge
            variant={dirtyCount > 0 ? 'warning' : 'secondary'}
            size="xs"
            className="h-4.5 shrink-0 border-0 pl-2 pr-2.5 py-0 font-mono text-task-timer leading-3"
          >
            {dirtyCount > 0 ? t('worktreeDirtyShort', { count: dirtyCount }) : t('worktreeClean')}
          </Badge>
        )}
      </div>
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
    </div>
  );
});
