import { usePersistCallback } from '@batonai/ui';
import { memo, useState } from 'react';
import type { IssueWorktreeStatus, TaskBoardError } from '../../task-board/task-board.interface';
import { WorktreeCardView } from './worktree-card-view';
import { WorktreeCompactView } from './worktree-compact-view';

export interface IssueWorktreeSectionProps {
  readonly branchName?: string;
  readonly worktreePath?: string;
  readonly worktree?: IssueWorktreeStatus;
  readonly removing?: boolean;
  readonly opening?: boolean;
  readonly openError?: TaskBoardError;
  readonly variant?: 'card' | 'compact';
  readonly onRemove?: () => void;
  readonly onOpen?: () => void;
}

export interface WorktreeViewProps extends IssueWorktreeSectionProps {
  readonly copyTarget: string;
  readonly copied: boolean;
  readonly onCopy: () => void;
}

export const IssueWorktreeSection = memo(function IssueWorktreeSection({
  variant = 'card',
  openError,
  ...props
}: IssueWorktreeSectionProps) {
  const [copied, setCopied] = useState(false);
  const hasWorktree = Boolean(props.worktree?.exists || props.worktreePath || props.branchName);
  const copyTarget = props.worktreePath || props.branchName || '';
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
  const View = variant === 'compact' ? WorktreeCompactView : WorktreeCardView;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <View {...props} copyTarget={copyTarget} copied={copied} onCopy={handleCopy} />
      {openError && (
        <p role="alert" className="text-caption text-destructive wrap-anywhere">
          {openError.message}
        </p>
      )}
    </div>
  );
});
