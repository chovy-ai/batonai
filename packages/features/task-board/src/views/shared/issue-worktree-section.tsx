import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button } from '@batonai/ui/components';
import { GitBranch } from '@batonai/ui/icons';
import { memo, useState } from 'react';
import type { IssueWorktreeStatus } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export interface IssueWorktreeSectionProps {
  readonly branchName?: string;
  readonly worktreePath?: string;
  readonly worktree?: IssueWorktreeStatus;
  readonly removing?: boolean;
  readonly variant?: 'card' | 'compact';
  readonly onRemove?: () => void;
}

interface WorktreeViewProps {
  readonly branchName?: string;
  readonly worktreePath?: string;
  readonly worktree?: IssueWorktreeStatus;
  readonly copyTarget: string;
  readonly copied: boolean;
  readonly removing: boolean;
  readonly onCopy: () => void;
  readonly onRemove?: () => void;
}

const WorktreeCompactView = memo(function WorktreeCompactView({
  branchName,
  worktree,
  copyTarget,
  copied,
  removing,
  onCopy,
  onRemove,
}: WorktreeViewProps) {
  const t = useTranslator(taskBoardMessages);
  const dirtyCount = worktree?.dirtyFiles ?? 0;
  return (
    <div className="flex min-h-9 min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-sidebar px-2.5 py-1">
      <div className="flex min-w-0 items-center gap-2">
        <GitBranch size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        {branchName && (
          <span className="truncate font-mono text-caption font-medium text-foreground">
            {branchName}
          </span>
        )}
        {worktree && (
          <Badge
            variant={dirtyCount > 0 ? 'warning' : 'secondary'}
            size="xs"
            className="shrink-0 font-mono"
          >
            {dirtyCount > 0 ? t('worktreeDirtyShort', { count: dirtyCount }) : t('worktreeClean')}
          </Badge>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {copyTarget && (
          <Button size="xs" variant="outline" onClick={onCopy}>
            {copied ? t('copyPath') : t('copyAction')}
          </Button>
        )}
        {onRemove && (
          <Button size="xs" variant="destructive" disabled={removing} onClick={onRemove}>
            {t('cleanAction')}
          </Button>
        )}
      </div>
    </div>
  );
});

const WorktreeCardView = memo(function WorktreeCardView({
  branchName,
  worktreePath,
  worktree,
  copyTarget,
  removing,
  onCopy,
  onRemove,
}: WorktreeViewProps) {
  const t = useTranslator(taskBoardMessages);
  const dirtyCount = worktree?.dirtyFiles ?? 0;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-micro font-semibold text-muted-foreground">{t('gitWorktreeHeading')}</h3>
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
        {branchName && (
          <div className="flex min-w-0 items-center gap-1.5">
            <GitBranch size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="truncate font-mono text-caption font-semibold text-foreground">
              {branchName}
            </span>
          </div>
        )}

        {worktree && (
          <Badge
            variant={dirtyCount > 0 ? 'warning' : 'secondary'}
            size="xs"
            className="w-fit font-mono"
          >
            {dirtyCount > 0
              ? t('worktreeActiveDirty', { count: dirtyCount })
              : t('worktreeActiveClean')}
          </Badge>
        )}

        {worktreePath && (
          <span className="truncate font-mono text-micro text-muted-foreground">
            {worktreePath}
          </span>
        )}

        {(copyTarget || onRemove) && (
          <div className="flex items-center gap-1.5 pt-0.5">
            {copyTarget && (
              <Button size="xs" variant="outline" onClick={onCopy}>
                {t('copyAction')}
              </Button>
            )}
            {onRemove && (
              <Button size="xs" variant="destructive" disabled={removing} onClick={onRemove}>
                {t('cleanAction')}
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
});

export const IssueWorktreeSection = memo(function IssueWorktreeSection({
  branchName,
  worktreePath,
  worktree,
  removing = false,
  variant = 'card',
  onRemove,
}: IssueWorktreeSectionProps) {
  const [copied, setCopied] = useState(false);

  const hasWorktree = Boolean(worktree?.exists || worktreePath || branchName);
  const copyTarget = worktreePath || branchName || '';

  const handleCopy = usePersistCallback(() => {
    if (!copyTarget || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(copyTarget).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  });

  if (!hasWorktree) {
    return null;
  }

  if (variant === 'compact') {
    return (
      <WorktreeCompactView
        branchName={branchName}
        worktreePath={worktreePath}
        worktree={worktree}
        copyTarget={copyTarget}
        copied={copied}
        removing={removing}
        onCopy={handleCopy}
        onRemove={onRemove}
      />
    );
  }

  return (
    <WorktreeCardView
      branchName={branchName}
      worktreePath={worktreePath}
      worktree={worktree}
      copyTarget={copyTarget}
      copied={copied}
      removing={removing}
      onCopy={handleCopy}
      onRemove={onRemove}
    />
  );
});
