import { memo } from 'react';
import {
  Ellipsis,
  ExternalLink,
  GitBranch,
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Link2,
  RefreshCw,
} from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuTrigger } from '../menu/menu-trigger';
import type { PullRequestStatusKind } from './pull-request-presentation';

export interface PullRequestActionsMenuLabels {
  readonly moreActions: string;
  readonly closePr: string;
  readonly reopenPr: string;
  readonly convertToDraft: string;
  readonly markReady: string;
  readonly updateBranch: string;
  readonly enableAutoMerge: string;
  readonly disableAutoMerge: string;
  readonly copyLink: string;
  readonly openOnGithub: string;
  readonly refresh: string;
}

export interface PullRequestActionsMenuProps {
  readonly status: PullRequestStatusKind;
  readonly isDraft: boolean;
  readonly autoMergeEnabled: boolean;
  readonly allowAutoMerge: boolean;
  readonly busy?: boolean;
  readonly labels: PullRequestActionsMenuLabels;
  readonly onClose: () => void;
  readonly onReopen: () => void;
  readonly onSetDraft: () => void;
  readonly onMarkReady: () => void;
  readonly onUpdateBranch: () => void;
  readonly onToggleAutoMerge: () => void;
  readonly onCopyLink: () => void;
  readonly onOpenExternal: () => void;
  readonly onRefresh: () => void;
}

export const PullRequestActionsMenu = memo(function PullRequestActionsMenu({
  status,
  isDraft,
  autoMergeEnabled,
  allowAutoMerge,
  busy = false,
  labels,
  onClose,
  onReopen,
  onSetDraft,
  onMarkReady,
  onUpdateBranch,
  onToggleAutoMerge,
  onCopyLink,
  onOpenExternal,
  onRefresh,
}: PullRequestActionsMenuProps) {
  const isOpen = status === 'open';
  const isClosed = status === 'closed';

  return (
    <Menu>
      <MenuTrigger
        disabled={busy}
        render={
          <Button variant="outline" size="icon-xs" aria-label={labels.moreActions}>
            <Ellipsis aria-hidden className="size-3.5" />
          </Button>
        }
      />
      <MenuPopup align="end" side="bottom">
        {isOpen ? (
          <>
            {isDraft ? (
              <MenuItem disabled={busy} onClick={onMarkReady}>
                <GitPullRequestArrow aria-hidden className="size-3.5" />
                <span>{labels.markReady}</span>
              </MenuItem>
            ) : (
              <MenuItem disabled={busy} onClick={onSetDraft}>
                <GitPullRequestDraft aria-hidden className="size-3.5" />
                <span>{labels.convertToDraft}</span>
              </MenuItem>
            )}
            <MenuItem disabled={busy} onClick={onUpdateBranch}>
              <GitBranch aria-hidden className="size-3.5" />
              <span>{labels.updateBranch}</span>
            </MenuItem>
            {allowAutoMerge ? (
              <MenuItem disabled={busy} onClick={onToggleAutoMerge}>
                <GitMerge aria-hidden className="size-3.5" />
                <span>{autoMergeEnabled ? labels.disableAutoMerge : labels.enableAutoMerge}</span>
              </MenuItem>
            ) : null}
            <MenuItem disabled={busy} onClick={onClose}>
              <GitPullRequestClosed aria-hidden className="size-3.5 text-destructive" />
              <span>{labels.closePr}</span>
            </MenuItem>
            <MenuSeparator />
          </>
        ) : null}
        {isClosed ? (
          <>
            <MenuItem disabled={busy} onClick={onReopen}>
              <GitPullRequestArrow aria-hidden className="size-3.5 text-success-foreground" />
              <span>{labels.reopenPr}</span>
            </MenuItem>
            <MenuSeparator />
          </>
        ) : null}
        <MenuItem onClick={onCopyLink}>
          <Link2 aria-hidden className="size-3.5" />
          <span>{labels.copyLink}</span>
        </MenuItem>
        <MenuItem onClick={onOpenExternal}>
          <ExternalLink aria-hidden className="size-3.5" />
          <span>{labels.openOnGithub}</span>
        </MenuItem>
        <MenuItem disabled={busy} onClick={onRefresh}>
          <RefreshCw aria-hidden className="size-3.5" />
          <span>{labels.refresh}</span>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
});
